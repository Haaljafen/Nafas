"""
Local stand-in for IoTDA's data forwarding rule.

Subscribes to Mosquitto, wraps every device report the way IoTDA does and POSTs it to the API's
/ingest/iotda, so the API code is the same locally and on Huawei Cloud (contract/README.md).

Settings come from the environment (.env.example): MQTT_HOST, MQTT_PORT, MQTT_TLS, MQTT_USERNAME,
MQTT_PASSWORD, API_BASE_URL. Optional: IOTDA_PRODUCT_ID, MQTT_CLIENT_ID.
"""
import json
import logging
import os
import re
import urllib.error
import urllib.request

# Exactly this pattern: a "#" subscription does not match topics that start with "$".
TOPIC = "$oc/devices/+/sys/properties/report"
TOPIC_RE = re.compile(r"^\$oc/devices/([^/]+)/sys/properties/report$")

log = logging.getLogger("local-bridge")


def wrap(topic: str, payload: bytes, product_id: str = "local") -> dict:
    """The IoTDA HTTP push body for one device report. Raises ValueError for anything that is not one."""
    match = TOPIC_RE.match(topic)
    if not match:
        raise ValueError(f"not a property report topic: {topic!r}")
    body = json.loads(payload)
    if not isinstance(body, dict) or not isinstance(body.get("services"), list):
        raise ValueError("report has no services list")
    return {
        "resource": "device.property",
        "event": "report",
        "notify_data": {
            "header": {"device_id": match.group(1), "product_id": product_id},
            "body": body,
        },
    }


def forward(wrapped: dict, api_base_url: str, timeout: float = 5.0) -> int:
    """POSTs to API_BASE_URL/ingest/iotda. Returns the HTTP status; raises OSError when the API is unreachable."""
    request = urllib.request.Request(
        api_base_url.rstrip("/") + "/ingest/iotda",
        data=json.dumps(wrapped).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status
    except urllib.error.HTTPError as error:  # the API answered with an error status
        return error.code


def start(host, port, api_base_url, product_id="local", username=None, password=None, tls=False,
          client_id="nafas-local-bridge"):
    """Connects, subscribes and starts forwarding in a background thread. Returns the MQTT client."""
    import paho.mqtt.client as mqtt

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id)  # two clients with one id kick each other off
    if username:
        client.username_pw_set(username, password)
    if tls:
        client.tls_set()

    def on_connect(client, userdata, flags, reason_code, properties):
        log.info("connected to %s:%s (%s), subscribing to %s", host, port, reason_code, TOPIC)
        client.subscribe(TOPIC, qos=1)  # inside on_connect, so a reconnect subscribes again

    def on_message(client, userdata, message):
        try:
            wrapped = wrap(message.topic, message.payload, product_id)
        except ValueError as error:
            log.warning("dropped a message on %s: %s", message.topic, error)
            return
        device_id = wrapped["notify_data"]["header"]["device_id"]
        try:
            status = forward(wrapped, api_base_url)
        except OSError as error:
            log.error("device %s: API not reachable at %s: %s", device_id, api_base_url, error)
            return
        log.info("device %s -> %s/ingest/iotda: HTTP %s", device_id, api_base_url, status)

    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(host, port)
    client.loop_start()
    return client


def main():
    import time

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    client = start(
        host=os.getenv("MQTT_HOST", "localhost"),
        port=int(os.getenv("MQTT_PORT", "1883")),
        api_base_url=os.getenv("API_BASE_URL", "http://localhost:8000"),
        product_id=os.getenv("IOTDA_PRODUCT_ID", "local"),
        username=os.getenv("MQTT_USERNAME") or None,
        password=os.getenv("MQTT_PASSWORD") or None,
        tls=os.getenv("MQTT_TLS", "false").lower() == "true",
        client_id=os.getenv("MQTT_CLIENT_ID") or "nafas-local-bridge",
    )
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        client.disconnect()
        client.loop_stop()


if __name__ == "__main__":
    main()

import json
import socket
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

import bridge
from simulator import generator, virtual_device

REPORT = generator.report(next(generator.summaries([("smoke", 1)], seed=1)), "20261207T081500Z")


# --- wrapping ---

def test_wrap_gives_the_iotda_push_format():
    wrapped = bridge.wrap("$oc/devices/nafas-sim-01/sys/properties/report", json.dumps(REPORT).encode(), "p1")
    assert wrapped == {
        "resource": "device.property",
        "event": "report",
        "notify_data": {"header": {"device_id": "nafas-sim-01", "product_id": "p1"}, "body": REPORT},
    }
    assert wrapped["notify_data"]["body"]["services"][0]["properties"]["simulated"] is True


def test_the_subscription_is_the_exact_iotda_pattern():
    assert bridge.TOPIC == "$oc/devices/+/sys/properties/report"


@pytest.mark.parametrize("topic", [
    "devices/x/sys/properties/report",
    "$oc/devices/x/sys/properties/set",
    "$oc/devices/a/b/sys/properties/report",
    "$oc/devices//sys/properties/report",
])
def test_wrap_rejects_other_topics(topic):
    with pytest.raises(ValueError):
        bridge.wrap(topic, json.dumps(REPORT).encode())


@pytest.mark.parametrize("payload", [b"not json", b"[]", b'{"services": "no"}', b"{}"])
def test_wrap_rejects_bad_payloads(payload):
    with pytest.raises(ValueError):  # json.JSONDecodeError is a ValueError
        bridge.wrap("$oc/devices/x/sys/properties/report", payload)


# --- a real broker and a stand-in for the API ---

class Capture(BaseHTTPRequestHandler):
    received = []

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        Capture.received.append((self.path, self.headers["Content-Type"], json.loads(body)))
        self.send_response(200)
        self.end_headers()

    def log_message(self, *args):
        pass


def broker_up(host="localhost", port=1883):
    try:
        socket.create_connection((host, port), timeout=1).close()
        return True
    except OSError:
        return False


@pytest.mark.skipif(not broker_up(), reason="needs the local Mosquitto from `docker compose up -d`")
def test_simulator_message_through_mosquitto_reaches_ingest_iotda():
    Capture.received.clear()
    server = HTTPServer(("127.0.0.1", 0), Capture)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    client = bridge.start("localhost", 1883, f"http://127.0.0.1:{server.server_port}",
                          client_id="pytest-bridge-" + uuid.uuid4().hex[:8])  # the compose bridge may be running too
    publisher = None
    device = None
    try:
        time.sleep(1)  # let the subscription settle
        device = "pytest-bridge-" + uuid.uuid4().hex[:8]
        publisher = virtual_device.connect(device)
        virtual_device.run(virtual_device.Confirmed(publisher), device, [("smoke", 1)], interval=0, seed=1)
        for _ in range(50):
            mine = [r for r in Capture.received if r[2]["notify_data"]["header"]["device_id"] == device]
            if mine:
                break
            time.sleep(0.1)
        assert mine, "nothing reached /ingest/iotda"
        path, content_type, body = mine[0]
        assert path == "/ingest/iotda" and content_type == "application/json"
        assert (body["resource"], body["event"]) == ("device.property", "report")
        service = body["notify_data"]["body"]["services"][0]
        assert service["service_id"] == "Air" and service["properties"]["simulated"] is True
    finally:
        if publisher:
            publisher.disconnect()
            publisher.loop_stop()
        client.disconnect()
        client.loop_stop()
        server.shutdown()
        if device:
            forget(device)


def forget(device):
    """If the compose bridge also saw the message, the real API registered this device: remove it again."""
    try:
        from sqlalchemy import text

        from api.app.cache import device_key, get_redis
        from api.app.db import get_engine

        with get_engine().begin() as conn:
            conn.execute(text("DELETE FROM devices WHERE id = :id"), {"id": device})
        get_redis().delete(device_key(device))
    except Exception:
        pass  # no local database, nothing to clean

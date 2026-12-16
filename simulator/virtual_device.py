"""
Virtual Nafas device: publishes what the ESP32 will send.

  python -m simulator.virtual_device --device nafas-sim-01 --scenario bakhoor_living_room --fast

Connection settings come from the environment (see .env.example).
--csv writes labelled training data to DATA_DIR instead of publishing.
"""
import argparse
import csv
import json
import os
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from simulator import generator

SCENARIO_DIR = Path(__file__).parent / "scenarios"
TOPIC = "$oc/devices/{}/sys/properties/report"


def load_scenario(name):
    path = SCENARIO_DIR / f"{name}.json"
    if not path.is_file():
        names = ", ".join(sorted(p.stem for p in SCENARIO_DIR.glob("*.json")))
        raise ValueError(f"no scenario {name!r}. Available: {names}")
    return [(p["class"], p["minutes"]) for p in json.loads(path.read_text())["phases"]]


def run(client, device_id, phases, interval, sleep=time.sleep, seed=None, warmup=False, sos=False):
    """Publishes one report per scenario minute, `interval` seconds apart."""
    start = datetime.now(timezone.utc)
    for i, properties in enumerate(generator.summaries(phases, seed=seed, warmup=warmup)):
        if i:
            sleep(interval)
        if sos and i == 0:
            properties["event"] = "sos"
        # Reports are a minute apart on the device's clock, even when --fast sends them quicker.
        event_time = (start + timedelta(minutes=i)).strftime("%Y%m%dT%H%M%SZ")
        message = generator.report(properties, event_time)
        client.publish(TOPIC.format(device_id), json.dumps(message), qos=1)


def write_csv(name, phases, seed):
    """One labelled recording (a "session") per file, so training can hold whole sessions out."""
    folder = Path(os.getenv("DATA_DIR", "./data")) / "simulated"
    folder.mkdir(parents=True, exist_ok=True)
    session = f"{name}-{seed}"
    path = folder / f"{session}.csv"
    rows = [
        {"session": session, "minute": i, "label": label, **properties}
        for i, (label, properties) in enumerate(generator.labelled_summaries(phases, seed=seed))
    ]
    with path.open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
    return path


def connect(device_id):
    import paho.mqtt.client as mqtt

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=os.getenv("MQTT_CLIENT_ID") or device_id)
    if os.getenv("MQTT_USERNAME"):
        client.username_pw_set(os.environ["MQTT_USERNAME"], os.getenv("MQTT_PASSWORD"))
    if os.getenv("MQTT_TLS", "false").lower() == "true":
        client.tls_set(ca_certs=os.getenv("MQTT_CA_CERT") or None)
    client.connect(os.getenv("MQTT_HOST", "localhost"), int(os.getenv("MQTT_PORT", "1883")))
    client.loop_start()
    return client


class Confirmed:
    """Waits for the broker to acknowledge each report, so a lost one is an error, not silence."""

    def __init__(self, client):
        self.client = client

    def publish(self, topic, payload, qos):
        info = self.client.publish(topic, payload, qos=qos)
        info.wait_for_publish(timeout=10)
        if not info.is_published():
            raise SystemExit("the broker did not acknowledge the report; check MQTT_HOST and the credentials")
        print(topic, payload, flush=True)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Nafas virtual device")
    parser.add_argument("--device", default=os.getenv("MQTT_DEVICE_ID", "nafas-sim-01"))
    parser.add_argument("--scenario", required=True)
    parser.add_argument("--fast", action="store_true", help="one report per second instead of per minute")
    parser.add_argument("--seed", type=int, help="repeat the same data")
    parser.add_argument("--warmup", action="store_true", help="start with a cold gas sensor")
    parser.add_argument("--sos", action="store_true", help="mark the first report as a long press")
    parser.add_argument("--csv", action="store_true", help="write labelled data to DATA_DIR, publish nothing")
    args = parser.parse_args(argv)

    try:
        phases = load_scenario(args.scenario)
    except ValueError as error:
        parser.error(str(error))

    if args.csv:
        print(write_csv(args.scenario, phases, 0 if args.seed is None else args.seed))
        return

    client = connect(args.device)
    try:
        run(Confirmed(client), args.device, phases, interval=1 if args.fast else 60,
            seed=args.seed, warmup=args.warmup, sos=args.sos)
    finally:
        client.disconnect()
        client.loop_stop()


if __name__ == "__main__":
    main()

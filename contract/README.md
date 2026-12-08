# contract/

The messages that connect the device, the cloud and the app. Whoever owns the task decides. Record contract changes in docs/decisions.md and mention them in the commit message so the team sees them.

| File | What it is | Status |
|---|---|---|
| `payload.schema.json` | The 60-second summary the device/simulator sends | Draft v0.1 — confirm in the "payload contract" issue |
| `device-model.json` | IoTDA product model (service `Air`, same properties) | To create in the "IoTDA product + device model" issue |

## MQTT

- Topic (IoTDA and local Mosquitto, identical): `$oc/devices/{device_id}/sys/properties/report`
- QoS 1, JSON body = `payload.schema.json`.
- Note: topics starting with `$` are not matched by the `#` wildcard. Subscribe to the exact pattern `$oc/devices/+/sys/properties/report`.

## IoTDA → API (HTTP push)

IoTDA's data forwarding rule POSTs each report to `POST /ingest/iotda`, wrapped roughly like this (confirm the exact shape in the IoTDA docs when we set up the rule):

```json
{
  "resource": "device.property",
  "event": "report",
  "notify_data": {
    "header": { "device_id": "nafas-sim-01", "product_id": "..." },
    "body": { "services": [ { "service_id": "Air", "properties": { "...": "..." }, "event_time": "20261207T081500Z" } ] }
  }
}
```

Locally, `infra/local-bridge` subscribes to Mosquitto and POSTs the same wrapper, so the API code is the same in both places.

# infra/

| Path | What | Status |
|---|---|---|
| `schema.sql` | MySQL schema; loaded by docker compose on first start, and run once on RDS | v1.0, loads on local MySQL 8.0. Not yet run on RDS (needs #2) |
| `mosquitto/` | Local MQTT broker config (stand-in for IoTDA) | Ready |
| `local-bridge/` | Subscribes to Mosquitto `$oc/devices/+/sys/properties/report` and POSTs IoTDA's HTTP push wrapper to `/ingest/iotda` | Built (`bridge.py`, Dockerfile, compose service). A simulator message reaches `/ingest/iotda` in IoTDA's wrapper; `/ingest/iotda` stores the reading in MySQL and the live state in Redis (#33) |
| `provision/` | The `nafas-provision` skill: the agent prompts, KooCLI commands and settings used to create ECS, RDS, Redis, OBS and IoTDA on Huawei Cloud | To build when the account is ready |

Local object storage has no container: files go in the `DATA_DIR` folder (`./data`, git-ignored), the stand-in for OBS.

Reset the local database (wipes data): `docker compose down -v && docker compose up -d`.

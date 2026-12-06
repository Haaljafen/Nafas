# infra/

| Path | What | Status |
|---|---|---|
| `schema.sql` | MySQL schema; loaded by docker compose on first start, and run once on RDS | Draft v0.1 |
| `mosquitto/` | Local MQTT broker config (stand-in for IoTDA) | Ready |
| `local-bridge/` | Subscribes to Mosquitto `$oc/devices/+/sys/properties/report` and POSTs IoTDA's HTTP push wrapper to `/ingest/iotda` | To build (Week 1, with the ingest task) |
| `provision/` | The `nafas-provision` skill: the agent prompts, KooCLI commands and settings used to create ECS, RDS, Redis, OBS and IoTDA on Huawei Cloud | To build when the account is ready |

Local object storage has no container: files go in the `DATA_DIR` folder (`./data`, git-ignored), the stand-in for OBS.

Reset the local database (wipes data): `docker compose down -v && docker compose up -d`.

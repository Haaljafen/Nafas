# firmware/ — ESP32-C3 (after the hardware arrives)

- Sensors: PMSA003 (UART), SGP41 + SCD40 (I²C). Read every 2 s; humidity-correct PM with SCD40 RH.
- Send the 60-second summary from `contract/payload.schema.json` (with `"simulated": false`) to IoTDA over MQTT/TLS every 30–60 s, or at once when the light turns red.
- LED: green / amber / red from the last decision; works offline with local rules; dims in night mode.
- Long press = SOS (`"event": "sos"`). No Wi-Fi → BLE through the app; no link → buffer readings.
- No secrets in the source: device credentials go in a git-ignored `secrets.h`.

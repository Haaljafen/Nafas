# simulator/ — synthetic data and the virtual device

Python 3.11, numpy, paho-mqtt.

## Rules
- `generator.py`: produces 2-second raw readings per class with realistic noise and the physical signature of each type:
  smoke = fine particles rise fast; dust = mostly coarse particles (low fine_ratio); smell = VOC/NOx rise, particles flat; stuffy = CO₂ climbs above 1000 ppm; clean = low and steady. Include sensor warm-up (SGP41 needs time after power-on) so we can test false alerts.
- Builds the same 60-second summary the firmware will (see `contract/payload.schema.json`), always with `"simulated": true`. Samples where `voc` is 0 (SGP41 warming up) are left out of `voc` and `voc_rise`; if every sample is 0, both are 0. The firmware must do the same.
- `virtual_device.py --device nafas-sim-01 --scenario bakhoor_living_room`: publishes summaries to `$oc/devices/{id}/sys/properties/report` on `MQTT_HOST` (Mosquitto locally, IoTDA in the cloud). SOS = `"event": "sos"`.
- Scenarios in `scenarios/` as small YAML/JSON timelines: `bakhoor_living_room`, `stuffy_classroom`, `vape_cafe`, `dust_storm`, `perfume_bedroom`, `clean_day`.
- `--fast` mode (e.g. 1 summary per second) for demos and tests.
- Labelled CSV output for training goes to `DATA_DIR` locally (OBS in the cloud), never into git.
- Labels describe the air, not the script: the rule threshold (`ml/rules.py`) the noise-free signal crosses that minute (docs/decisions.md, 2026-12-23).
- `dataset.py --out <new folder> --seed N`: the training set, with strength, length, start, background and humidity varied per session, and some overlapping events. Commands in `ml/README.md`.

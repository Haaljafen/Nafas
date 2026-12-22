# Metrics

Mark every row **Simulated** or **Real**. Never mix them in one number.

| Metric | How measured | Target | Result | Data | Date |
|---|---|---|---|---|---|
| Pollution-type accuracy (5 classes) | Whole sessions held out, 20% of each scenario | ≥ 85% per class | 99.7% overall, every class above target, but the labels come from the rule thresholds (see below) | **Simulated** | 2026-12-23 |
| Event → alert time | Event start vs alert on phone | ≤ 60 s | | | |
| API processing per reading | API timing logs on ECS | < 500 ms | | | |
| Environment rebuild with agent | ECS, RDS, Redis, OBS, IoTDA via skill vs by hand | minutes vs hours | | | |
| Device cost | Parts list | $55–90 | | | |
| Labelled dataset | Readings in RDS/OBS | ≈ 27,000 real | | | |

## Accuracy per class
| Class | Precision | Recall | F1 | Data |
|---|---|---|---|---|
| clean | 99.8% | 99.6% | 99.7% | **Simulated** |
| dust | 100.0% | 100.0% | 100.0% | **Simulated** |
| smoke | 100.0% | 99.3% | 99.7% | **Simulated** |
| smell | 97.3% | 98.6% | 97.9% | **Simulated** |
| stuffy | 99.7% | 100.0% | 99.9% | **Simulated** |

Model `2026-12-23-synthetic-v3`, trained locally (not yet on ModelArts) on 204 simulated sessions (6,164 one-minute
summaries) and scored on 52 held-out simulated sessions (1,571 summaries). To rebuild it: `ml/README.md`.

**These scores show that the model learned our thresholds, not that it recognises real pollution.** Labels are the rule thresholds
applied to the noise-free simulated air (docs/decisions.md, 2026-12-23), and the tree finds the same limits again. Only recorded, hand-labelled
sessions can show whether the thresholds are right.

### Rules vs model (**Simulated**, same 1,571 held-out rows)
| | Rules | Model |
|---|---|---|
| Accuracy | 100.0% | 99.7% |
| Lowest precision or recall of any class | 100.0% | 97.3% |
| PM2.5 > 35 not called smoke or dust | 0 of 294 | 0 of 294 |
| False `stuffy` at CO₂ ≤ 1000 ppm | 0 of 1,127 | 1 of 1,127 |
| Accuracy over 10 other random splits | 99.8–100% | 99.6–100% |

The comparison favours the rules by construction: they define the labels, so only sensor noise near a threshold can make them miss.
The model gives no gain over the rules on this data, so there is no reason yet to use it instead of them.
Over the 10 other splits the model's lowest class score was 93.8%, and it made at most 4 false `stuffy` calls per split.

Earlier models on these same held-out rows: `2026-12-23-synthetic-v2` (before the rules changed) 95.4%, `2026-12-23-synthetic` (labels from the
scenario script) 70.3%. Their own published scores used other labels, so they are not comparable with this table.

### Confusion matrix (**Simulated**; rows = true class, columns = predicted)
| | clean | dust | smoke | smell | stuffy |
|---|---|---|---|---|---|
| clean | 820 | 0 | 0 | 2 | 1 |
| dust | 0 | 149 | 0 | 0 | 0 |
| smoke | 1 | 0 | 146 | 0 | 0 |
| smell | 1 | 0 | 0 | 71 | 0 |
| stuffy | 0 | 0 | 0 | 0 | 380 |

### What varies between sessions
Event strength 0.5–1.5×, event length, start time, background levels (PM, VOC, NOx, CO₂), humidity and temperature, plus 36 sessions with two
overlapping events. Humidity changes `rh` only: it is not a model input, and the simulator does not model humidity errors in the particle sensor.

### What the rule change did (same 7,735 simulated minutes, labels before → after)
Rules changed 2026-12-23: smoke > dust > smell > stuffy > clean, and PM2.5 above 35 is never `clean`. 340 minutes (4.4%) got another label:

| Before | After | Minutes |
|---|---|---|
| stuffy | dust | 141 |
| stuffy | smoke | 136 |
| stuffy | smell | 43 |
| clean | smoke | 20 |

All 1,508 minutes with PM2.5 above 35 are now `smoke` or `dust`. Before, 294 of them were `stuffy` (274) or `clean` (20).

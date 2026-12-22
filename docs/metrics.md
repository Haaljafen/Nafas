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
| smoke | 100.0% | 99.2% | 99.6% | **Simulated** |
| smell | 96.7% | 98.3% | 97.5% | **Simulated** |
| stuffy | 99.8% | 100.0% | 99.9% | **Simulated** |

Model `2026-12-23-synthetic-v2`, trained locally (not yet on ModelArts) on 204 simulated sessions (6,164 one-minute
summaries) and scored on 52 held-out simulated sessions (1,571 summaries). To rebuild it: `ml/README.md`.

**These scores show that the model learned our thresholds, not that it recognises real pollution.** Labels are the rule thresholds
applied to the noise-free simulated air (docs/decisions.md, 2026-12-23), and the tree finds the same limits again. Only recorded, hand-labelled
sessions can show whether the thresholds are right.

### Rules vs model (**Simulated**, same 1,571 held-out rows)
| | Rules | Model |
|---|---|---|
| Accuracy | 100.0% | 99.7% |
| Lowest precision or recall of any class | 100.0% | 96.7% |
| False `stuffy` at CO₂ ≤ 1000 ppm | 0 of 1,127 | 1 of 1,127 |
| Accuracy over 10 other random splits | 99.8–100% | 99.5–99.9% |

The comparison favours the rules by construction: they define the labels, so only sensor noise near a threshold can make them miss.
The model gives no gain over the rules on this data, so there is no reason yet to use it instead of them.
Over the 10 other splits the model's lowest class score was 90.3%, and it made at most 4 false `stuffy` calls per split.

The first model (`2026-12-23-synthetic`, labels from the scenario script, seeds differing only in noise) gets 67.7% on these held-out rows,
with 333 false `stuffy` calls. Its earlier 93.4% was measured on an easier test with other labels, so the two results are not comparable.

### Confusion matrix (**Simulated**; rows = true class, columns = predicted)
| | clean | dust | smoke | smell | stuffy |
|---|---|---|---|---|---|
| clean | 824 | 0 | 0 | 2 | 1 |
| dust | 0 | 110 | 0 | 0 | 0 |
| smoke | 1 | 0 | 129 | 0 | 0 |
| smell | 1 | 0 | 0 | 59 | 0 |
| stuffy | 0 | 0 | 0 | 0 | 444 |

### What varies between sessions
Event strength 0.5–1.5×, event length, start time, background levels (PM, VOC, NOx, CO₂), humidity and temperature, plus 36 sessions with two
overlapping events. Humidity changes `rh` only: it is not a model input, and the simulator does not model humidity errors in the particle sensor.

### Found while checking (all 7,735 simulated minutes)
- **`stuffy` hides particles.** In 274 minutes CO₂ was above 1000 ppm and PM2.5 above 35 at the same time. The first matching rule wins,
  so all 274 are `stuffy`, even with smoke or dust in the air.
- **High PM2.5 can be `clean`.** In 20 minutes PM2.5 was above 35 (up to 69) but `fine_ratio` was between 0.5 and 0.7, which is neither dust nor smoke.

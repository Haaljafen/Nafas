# Metrics

Mark every row **Simulated** or **Real**. Never mix them in one number.

| Metric | How measured | Target | Result | Data | Date |
|---|---|---|---|---|---|
| Pollution-type accuracy (5 classes) | Whole sessions held out (simulated run: 4 per class) | ≥ 85% per class | 93.4% overall; stuffy precision 68.2% is below target | **Simulated** | 2026-12-23 |
| Event → alert time | Event start vs alert on phone | ≤ 60 s | | | |
| API processing per reading | API timing logs on ECS | < 500 ms | | | |
| Environment rebuild with agent | ECS, RDS, Redis, OBS, IoTDA via skill vs by hand | minutes vs hours | | | |
| Device cost | Parts list | $55–90 | | | |
| Labelled dataset | Readings in RDS/OBS | ≈ 27,000 real | | | |

## Accuracy per class
| Class | Precision | Recall | F1 | Data |
|---|---|---|---|---|
| clean | 100.0% | 89.1% | 94.2% | **Simulated** |
| dust | 100.0% | 100.0% | 100.0% | **Simulated** |
| smoke | 100.0% | 100.0% | 100.0% | **Simulated** |
| smell | 100.0% | 100.0% | 100.0% | **Simulated** |
| stuffy | 68.2% | 100.0% | 81.1% | **Simulated** |

Model `2026-12-23-synthetic`, trained locally (not yet on ModelArts) on 96 simulated sessions (1,696 one-minute summaries)
and scored on 24 held-out simulated sessions (424 summaries). The rule baseline gets 90.3% on the same rows.

Confusion matrix (**Simulated**; rows = true class, columns = predicted):

| | clean | dust | smoke | smell | stuffy |
|---|---|---|---|---|---|
| clean | 228 | 0 | 0 | 0 | 28 |
| dust | 0 | 48 | 0 | 0 | 0 |
| smoke | 0 | 0 | 40 | 0 | 0 |
| smell | 0 | 0 | 0 | 20 | 0 |
| stuffy | 0 | 0 | 0 | 0 | 60 |

How to read these numbers:
- **They say nothing about real air.** The sessions are 6 scenarios with 20 seeds each, and seeds change only the sensor noise,
  so a held-out session is close to the training ones. With event strength halved in the simulator, smoke recall falls to 70% and stuffy to 67%.
- **All 28 errors are `clean` minutes called `stuffy`**, in `stuffy_classroom` after the windows open. The simulator labels those minutes
  `clean` at once, while CO₂ is still about 1,450 ppm, and labels the first minutes of `stuffy` while CO₂ is still low.
  The tree learned from this to answer `stuffy` at some CO₂ values under 916 ppm, so settle the labels before using it instead of the rules.

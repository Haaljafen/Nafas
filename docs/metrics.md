# Metrics

Mark every row **Simulated** or **Real**. Never mix them in one number.

| Metric | How measured | Target | Result | Data | Date |
|---|---|---|---|---|---|
| Pollution-type accuracy (5 classes) | One recorded session per class held out | ≥ 85% | | | |
| Event → alert time | Event start vs alert on phone | ≤ 60 s | | | |
| API processing per reading | API timing logs on ECS | < 500 ms | | | |
| Environment rebuild with agent | ECS, RDS, Redis, OBS, IoTDA via skill vs by hand | minutes vs hours | | | |
| Device cost | Parts list | $55–90 | | | |
| Labelled dataset | Readings in RDS/OBS | ≈ 27,000 real | | | |

## Accuracy per class
| Class | Precision | Recall | F1 | Data |
|---|---|---|---|---|
| clean | | | | |
| dust | | | | |
| smoke | | | | |
| smell | | | | |
| stuffy | | | | |

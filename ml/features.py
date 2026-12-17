"""
Features for the pollution-type classifier, from one 60-second summary.

Pure: no I/O. Used by the API, training and the simulator, so there is one definition.
The input is the `properties` of a report (contract/payload.schema.json).
"""

FEATURE_NAMES = ("pm25", "pm25_rise", "fine_ratio", "voc_rise", "nox", "co2")


def features(summary: dict) -> dict:
    """The six model inputs. fine_ratio = pm25 / max(pm10, 1): near 1 means fine particles, low means coarse."""
    return {
        "pm25": summary["pm25"],
        "pm25_rise": summary["pm25_rise"],
        "fine_ratio": summary["pm25"] / max(summary["pm10"], 1),
        "voc_rise": summary["voc_rise"],
        "nox": summary["nox"],
        "co2": summary["co2"],
    }

"""
Rule baseline: the fallback when no trained model is loaded, and the bar the model has to beat.

Starting thresholds are the ones in ml/AGENTS.md, to be tuned on our own tests.
Used by the API's decision engine and by the simulator's labels, so a change here changes both.
"""

CLASSES = ("clean", "dust", "smoke", "smell", "stuffy")

# Confidence is fixed per rule for now. The API treats < 0.6 as "ask the user".
MATCH_CONFIDENCE = 0.8
CLEAN_CONFIDENCE = 0.7


def rule_baseline(f: dict) -> tuple[str, float]:
    """f = ml.features.features(summary). Returns (label, confidence). First matching rule wins."""
    # Highest risk first: smoke > dust > smell > stuffy > clean, so CO2 never hides particles.
    if f["pm25_rise"] > 25 and f["fine_ratio"] > 0.7:  # smoke that is only starting, PM2.5 may still be low
        return "smoke", MATCH_CONFIDENCE
    if f["pm25"] > 35:  # never clean: mostly fine particles are smoke, mostly coarse ones dust
        return ("smoke" if f["fine_ratio"] >= 0.6 else "dust"), MATCH_CONFIDENCE
    if f["voc_rise"] > 100 and f["pm25_rise"] < 5:
        return "smell", MATCH_CONFIDENCE
    if f["nox"] > 20 and f["pm25_rise"] < 5:
        return "smell", MATCH_CONFIDENCE
    if f["co2"] > 1000:
        return "stuffy", MATCH_CONFIDENCE
    return "clean", CLEAN_CONFIDENCE

"""
Synthetic sensor data: 2-second raw readings per pollution class, and the 60-second
summary the firmware will send (contract/payload.schema.json).

The numbers are invented to give each class its physical signature. They are not
measurements, so everything made here carries simulated: true.

A scenario is a list of phases: (event, minutes) or (event, minutes, strength). An event is a class
name or "cooking"; events that overlap are joined with "+", e.g. ("cooking+stuffy", 5). Strength
scales how far the event moves the air from the background (1 = the levels below).

The label says what the air is, not what the script is doing: it is the class whose rule threshold
(ml/rules.py) the noise-free signal crosses in that minute. So air stays stuffy after the windows
open until CO2 is back at 1000 ppm, and is not stuffy before it gets there.
"""
import math
import random

from ml.features import features
from ml.rules import rule_baseline

CLASSES = ("clean", "dust", "smoke", "smell", "stuffy")
SAMPLE_S = 2
SAMPLES_PER_SUMMARY = 60 // SAMPLE_S

# SGP41: the gas indexes read 0 for about the first 45 s after power-on.
WARMUP_S = 45

CLEAN = {"pm25": 8.0, "pm10": 12.0, "voc": 100.0, "nox": 1.0, "co2": 600.0, "rh": 50.0, "temp": 25.0}

# Level each event drifts towards, where it differs from clean air.
TARGETS = {
    "clean": {},
    "dust": {"pm25": 70.0, "pm10": 220.0},
    "smoke": {"pm25": 110.0, "pm10": 125.0, "voc": 180.0, "nox": 4.0},
    "smell": {"voc": 350.0, "nox": 30.0},
    "stuffy": {"co2": 1600.0, "rh": 62.0, "temp": 27.0},
    "cooking": {"pm25": 90.0, "pm10": 110.0, "voc": 220.0, "nox": 12.0, "rh": 58.0, "temp": 27.0},
}

# Seconds to cover about 63 % of the way to a new level. CO2 builds up and clears slowly.
TAU_S = {"co2": 240.0}
DEFAULT_TAU_S = 45.0

# Sensor noise (standard deviation).
NOISE = {"pm25": 0.6, "pm10": 0.9, "voc": 2.0, "nox": 0.15, "co2": 8.0, "rh": 0.3, "temp": 0.05}


def _target(event, strength, background):
    """The level the air drifts towards: background plus the change each overlapping event makes."""
    target = dict(background)
    for name in event.split("+"):
        for key, level in TARGETS[name].items():
            target[key] += strength * (level - CLEAN[key])
    return target


def _samples(phases, seed, warmup, background):
    """Yields (event, noise-free air, sensor reading) every 2 seconds for the whole scenario."""
    unknown = [name for event, *_ in phases for name in event.split("+") if name not in TARGETS]
    if unknown:
        raise ValueError(f"unknown class {unknown[0]!r}, expected one of {', '.join(TARGETS)}")

    rng = random.Random(seed)
    background = {**CLEAN, **(background or {})}
    state = dict(background)
    elapsed = 0
    for event, minutes, *strength in phases:
        target = _target(event, strength[0] if strength else 1.0, background)
        for _ in range(round(minutes * SAMPLES_PER_SUMMARY)):
            reading = {}
            for key in state:
                step = 1 - math.exp(-SAMPLE_S / TAU_S.get(key, DEFAULT_TAU_S))
                state[key] += (target[key] - state[key]) * step
                reading[key] = max(0.0, state[key] + rng.gauss(0, NOISE[key]))
            if warmup and elapsed < WARMUP_S:
                reading["voc"] = reading["nox"] = 0.0
            else:
                reading["voc"] = min(reading["voc"], 500.0)
                reading["nox"] = min(max(reading["nox"], 1.0), 500.0)
            reading["rh"] = min(reading["rh"], 100.0)
            elapsed += SAMPLE_S
            yield event, dict(state), reading


def raw_readings(phases, seed=None, warmup=False, background=None):
    """Yields (event, reading) every 2 seconds for the whole scenario."""
    for event, _, reading in _samples(phases, seed, warmup, background):
        yield event, reading


def _per_minute(points):
    """Change per minute: the slope of a straight line fitted through (sample number, value) points.

    The sample number is the sample's place in the 60 s window, so leaving samples out does not
    squeeze the time axis. Fewer than two points give no slope: 0.
    """
    if len(points) < 2:
        return 0.0
    mid_i = sum(i for i, _ in points) / len(points)
    mid_v = sum(v for _, v in points) / len(points)
    num = sum((i - mid_i) * (v - mid_v) for i, v in points)
    den = sum((i - mid_i) ** 2 for i, _ in points)
    return num / den * (60 / SAMPLE_S)


def summarize(window):
    """The properties of one report, from a window of 2-second readings.

    The SGP41 reads a VOC index of 0 while it warms up. Those samples are left out of `voc` and
    `voc_rise`; if every sample is 0, both are reported as 0. The firmware must do the same.
    """
    voc = [(i, r["voc"]) for i, r in enumerate(window) if r["voc"] != 0]
    out = {}
    for key in CLEAN:
        if key == "voc":
            out[key] = round(sum(v for _, v in voc) / len(voc), 1) if voc else 0.0
        else:
            out[key] = round(sum(r[key] for r in window) / len(window), 1)
    out["pm25_rise"] = round(_per_minute([(i, r["pm25"]) for i, r in enumerate(window)]), 1)
    out["voc_rise"] = round(_per_minute(voc), 1) + 0.0  # + 0.0 turns -0.0 into 0.0
    out["event"] = "none"
    out["simulated"] = True
    return out


def label_of(air):
    """The class of one minute of noise-free air: the rule threshold it crosses, first match wins."""
    return rule_baseline(features(summarize(air)))[0]


def labelled_summaries(phases, seed=None, warmup=False, background=None):
    """Yields (class, properties), one per full minute of the scenario."""
    air, window = [], []
    for _, state, reading in _samples(phases, seed, warmup, background):
        air.append(state)
        window.append(reading)
        if len(window) == SAMPLES_PER_SUMMARY:
            yield label_of(air), summarize(window)
            air, window = [], []


def summaries(phases, seed=None, warmup=False, background=None):
    for _, properties in labelled_summaries(phases, seed, warmup, background):
        yield properties


def report(properties, event_time):
    """Wraps the properties in the IoTDA property report. event_time: yyyyMMddTHHmmssZ."""
    return {"services": [{"service_id": "Air", "event_time": event_time, "properties": properties}]}

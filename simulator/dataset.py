"""
Training set of varied simulated sessions, one labelled CSV per session.

  python -m simulator.dataset --out data/simulated-v2 --seed 0

Every session draws its own event strength (0.5x to 1.5x), event length, start time, background
levels and humidity, and some sessions have two overlapping events. So a held-out session is a
situation the model has not seen, not a training session with other noise.
The same seed gives the same files. All ranges are invented, not measured.
"""
import argparse
import csv
import random
from pathlib import Path

from simulator import generator

# Sessions per scenario. "a+b": b starts and ends while a goes on.
SESSIONS = {
    "clean": 40, "dust": 40, "smoke": 40, "smell": 40, "stuffy": 40, "cooking": 20,
    "stuffy+cooking": 12, "stuffy+smell": 8, "stuffy+dust": 8, "smell+smoke": 8,
}
MINUTES = {"dust": (5, 25), "smoke": (2, 12), "smell": (2, 10), "stuffy": (8, 30), "cooking": (4, 20)}
STRENGTH = (0.5, 1.5)
START = (1, 10)  # minutes of background air before the event; not a whole number, so windows cut across it
RECOVERY = (4, 20)


def background(rng):
    pm25 = rng.uniform(3, 25)
    return {
        "pm25": pm25,
        "pm10": pm25 * rng.uniform(1.3, 2.2),
        "voc": rng.uniform(70, 150),
        "nox": rng.uniform(1, 3),
        "co2": rng.uniform(420, 900),
        "rh": rng.uniform(25, 75),
        "temp": rng.uniform(20, 30),
    }


def phases(scenario, rng):
    """(phases, strength). Overlapping events share one strength."""
    if scenario == "clean":
        return [("clean", rng.uniform(10, 40))], 0.0
    strength = rng.uniform(*STRENGTH)
    first, _, second = scenario.partition("+")
    middle = [(first, rng.uniform(*MINUTES[first]), strength)]
    if second:
        middle += [(scenario, rng.uniform(*MINUTES[second]), strength), (first, rng.uniform(1, 5), strength)]
    return [("clean", rng.uniform(*START)), *middle, ("clean", rng.uniform(*RECOVERY))], strength


def sessions(seed=0, counts=None):
    """Yields (session name, rows)."""
    for scenario, count in (counts or SESSIONS).items():
        for n in range(count):
            session = f"{scenario.replace('+', '-and-')}-s{seed}-{n:03d}"
            rng = random.Random(session)
            air = background(rng)
            plan, strength = phases(scenario, rng)
            summaries = generator.labelled_summaries(plan, seed=session, background=air)
            yield session, [
                {"session": session, "scenario": scenario, "strength": round(strength, 2), "minute": i,
                 "label": label, **properties}
                for i, (label, properties) in enumerate(summaries)
            ]


def write(out, seed=0, counts=None):
    """Writes the CSVs into `out`, which must not hold any yet: two sets in one folder would mix."""
    out = Path(out)
    if out.is_dir() and any(out.rglob("*.csv")):
        raise ValueError(f"{out} already has CSV files; choose a new folder or delete it first")
    out.mkdir(parents=True, exist_ok=True)
    files = 0
    for session, rows in sessions(seed, counts):
        with (out / f"{session}.csv").open("w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)
        files += 1
    return files


def main(argv=None):
    parser = argparse.ArgumentParser(description="Write varied, labelled, simulated sessions for training")
    parser.add_argument("--out", required=True, help="new folder, inside DATA_DIR")
    parser.add_argument("--seed", type=int, default=0, help="same seed, same data")
    args = parser.parse_args(argv)
    try:
        print(f"{write(args.out, args.seed)} simulated sessions in {args.out}")
    except ValueError as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()

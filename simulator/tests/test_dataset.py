import json
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

from simulator import dataset, generator

SCHEMA = json.loads((Path(__file__).parents[2] / "contract" / "payload.schema.json").read_text())
FEW = {name: 4 for name in dataset.SESSIONS}


@pytest.fixture(scope="module")
def made():
    return dict(dataset.sessions(seed=0, counts=FEW))


def test_every_row_is_simulated_and_matches_the_contract(made):
    validator = Draft202012Validator(SCHEMA)
    extra = {"session", "scenario", "strength", "minute", "label"}
    for rows in made.values():
        for row in rows:
            assert row["simulated"] is True
            validator.validate(generator.report({k: v for k, v in row.items() if k not in extra}, "20261223T120000Z"))


def test_all_classes_are_covered(made):
    assert {row["label"] for rows in made.values() for row in rows} == set(generator.CLASSES)


def test_sessions_differ_in_strength_length_background_and_humidity(made):
    smoke = [rows for rows in made.values() if rows[0]["scenario"] == "smoke"]
    for value in (lambda r: r[0]["strength"], len, lambda r: r[0]["co2"], lambda r: r[0]["rh"]):
        assert len({value(rows) for rows in smoke}) > 1
    assert all(0.5 <= rows[0]["strength"] <= 1.5 for rows in smoke)


def test_mixed_sessions_have_both_signals_at_once(made):
    rows = [r for rows in made.values() if rows[0]["scenario"] == "stuffy+cooking" for r in rows]
    assert any(r["co2"] > 1000 and r["pm25"] > 35 for r in rows)


def test_same_seed_same_data_and_other_seed_other_data(made):
    assert dict(dataset.sessions(seed=0, counts=FEW)) == made
    assert not set(dict(dataset.sessions(seed=1, counts=FEW))) & set(made)


def test_never_mixes_with_csvs_already_in_the_folder(tmp_path):
    assert dataset.write(tmp_path / "new", counts={"clean": 2}) == 2
    with pytest.raises(ValueError, match="already has CSV"):
        dataset.write(tmp_path / "new", counts={"clean": 2})

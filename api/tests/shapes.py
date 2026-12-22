"""Compare a response with its example file in contract/api-examples (#15: "Tests compare each response's keys and types")."""
import json
import re
from pathlib import Path

EXAMPLES = Path(__file__).parents[2] / "contract" / "api-examples"


def example(name):
    return json.loads((EXAMPLES / f"{name}.json").read_text())


def kind(value):
    if isinstance(value, bool):
        return "bool"
    if isinstance(value, (int, float)):
        return "number"
    return type(value).__name__


def same_shape(actual, expected, path="$", optional=(), nullable=()):
    """Same keys everywhere (except `optional` paths), same JSON types; null in the example means null or text.
    Paths ignore list positions (`$.events.answer`). A list is checked element by element against the example's first element. `nullable` paths may also be null."""
    path = re.sub(r"\[\d+\]", "", path)
    if actual is None and path in nullable:
        return
    if isinstance(expected, dict):
        assert isinstance(actual, dict), f"{path}: expected an object, got {actual!r}"
        missing = set(expected) - set(actual) - {k for k in expected if f"{path}.{k}" in optional}
        extra = set(actual) - set(expected)
        assert not missing and not extra, f"{path}: missing {sorted(missing)}, unexpected {sorted(extra)}"
        for key, value in expected.items():
            if key in actual:
                same_shape(actual[key], value, f"{path}.{key}", optional, nullable)
    elif isinstance(expected, list):
        assert isinstance(actual, list), f"{path}: expected a list, got {actual!r}"
        if expected:
            for i, item in enumerate(actual):
                same_shape(item, expected[0], f"{path}[{i}]", optional, nullable)
    elif expected is None:
        assert actual is None or isinstance(actual, (str, dict)), f"{path}: expected null or text, got {actual!r}"
    else:
        assert kind(actual) == kind(expected), f"{path}: expected {kind(expected)}, got {actual!r}"

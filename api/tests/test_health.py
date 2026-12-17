from fastapi.testclient import TestClient

from api.app.main import app
from api.app.settings import Settings

client = TestClient(app)


def test_health_is_ok():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_openapi_page_is_served():
    assert client.get("/docs").status_code == 200
    assert "/health" in client.get("/openapi.json").json()["paths"]


def test_settings_come_from_the_environment(monkeypatch):
    monkeypatch.setenv("MYSQL_HOST", "db.example")
    monkeypatch.setenv("REDIS_PORT", "6380")
    monkeypatch.setenv("ENV", "cloud")
    s = Settings()
    assert (s.mysql_host, s.redis_port, s.env) == ("db.example", 6380, "cloud")


def test_api_uses_the_shared_ml_code():
    """#11: the API imports ml.features and ml.rules; there is no copy under api/."""
    from pathlib import Path

    import ml.features
    import ml.rules

    f = ml.features.features({"pm25": 8, "pm10": 12, "pm25_rise": 0, "voc_rise": 0, "nox": 1, "co2": 600})
    assert ml.rules.rule_baseline(f)[0] == "clean"
    api_dir = Path(__file__).parents[1]
    assert not list(api_dir.rglob("features.py")) and not list(api_dir.rglob("rules.py"))

import logging

import pytest

from api.app import alerts
from api.app.alerts import AlertError, EmergencyNumberError, send_alert
from api.app.settings import get_settings


@pytest.fixture(autouse=True)
def console_mode(monkeypatch):
    monkeypatch.setenv("ALERT_MODE", "console")
    get_settings.cache_clear()
    alerts.outbox.clear()
    yield
    get_settings.cache_clear()


def test_console_mode_logs_and_keeps_the_message(caplog):
    with caplog.at_level(logging.INFO, logger="nafas.alerts"):
        result = send_alert("sms", "+97330000001", "Leave now")
    assert (result.channel, result.asked_channel, result.to, result.message) == ("console", "sms", "+97330000001", "Leave now")
    assert "+97330000001" in caplog.text and "Leave now" in caplog.text
    assert list(alerts.outbox) == [result]


def test_email_goes_through_the_same_function():
    assert send_alert("email", "noor@example.com", "hello").asked_channel == "email"


@pytest.mark.parametrize("channel", ["push", "voice", "call", ""])
def test_unknown_channels_are_refused(channel):
    with pytest.raises(ValueError):
        send_alert(channel, "+97330000001", "x")
    assert not alerts.outbox


@pytest.mark.parametrize("to", ["", "   "])
def test_a_recipient_is_required(to):
    with pytest.raises(ValueError):
        send_alert("sms", to, "x")


@pytest.mark.parametrize("to", ["999", " 999 ", "tel:999", "00999", "112", "911", "997", "998"])
def test_never_messages_an_emergency_number(to):
    with pytest.raises(EmergencyNumberError):
        send_alert("sms", to, "x")
    assert not alerts.outbox


@pytest.mark.parametrize("to", ["+97330000001", "+97339990001", "noor@example.com"])
def test_ordinary_numbers_that_contain_999_or_112_are_fine(to):
    assert send_alert("sms" if to.startswith("+") else "email", to, "x").to == to


def test_cloud_mode_is_not_built_yet_and_says_so(monkeypatch):
    monkeypatch.setenv("ALERT_MODE", "cloud")
    get_settings.cache_clear()
    with pytest.raises(AlertError):
        send_alert("sms", "+97330000001", "x")
    assert not alerts.outbox

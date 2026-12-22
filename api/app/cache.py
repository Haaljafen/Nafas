"""Redis (DCS in the cloud): live state per device, one hash `dev:{id}`."""
from functools import lru_cache

import redis

from api.app.settings import get_settings


@lru_cache
def get_redis() -> redis.Redis:
    s = get_settings()
    return redis.Redis(
        host=s.redis_host,
        port=s.redis_port,
        password=s.redis_password or None,
        decode_responses=True,
        socket_timeout=2,
        socket_connect_timeout=2,
    )


def device_key(device_id: str) -> str:
    return f"dev:{device_id}"


def set_live_state(device_id: str, state: dict) -> None:
    """Merges `state` into the device's hash. Values are stored as strings, booleans as 1 / 0.
    A value of None removes the field, so a Stay clears the previous event id."""
    key = device_key(device_id)
    mapping = {k: int(v) if isinstance(v, bool) else v for k, v in state.items() if v is not None}
    gone = [k for k, v in state.items() if v is None]
    pipe = get_redis().pipeline()
    if mapping:
        pipe.hset(key, mapping=mapping)
    if gone:
        pipe.hdel(key, *gone)
    pipe.execute()


def get_live_state(device_id: str) -> dict:
    return get_redis().hgetall(device_key(device_id))

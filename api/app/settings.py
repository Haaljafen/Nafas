"""
Every host, port, key and password comes from environment variables (see .env.example).
Nothing is hard-coded, so the same image runs locally and on Huawei Cloud.
"""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Reads the process environment; a local .env file is a convenience for running outside Docker.
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "local"  # local | cloud

    mysql_host: str = "localhost"
    mysql_port: int = 3306
    mysql_db: str = "nafas"
    mysql_user: str = "nafas"
    mysql_password: str = ""

    redis_host: str = "localhost"
    redis_port: int = 6379
    redis_password: str = ""

    data_dir: str = "./data"

    api_base_url: str = "http://localhost:8000"
    jwt_secret: str = ""
    model_version: str = "rules"
    alert_mode: str = "console"  # console | cloud


@lru_cache
def get_settings() -> Settings:
    return Settings()

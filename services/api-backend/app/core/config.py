from functools import lru_cache
from typing import Annotated

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_prefix="AETHER_",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "aether-api"
    app_version: str = "1.11.0"
    schema_version: str = "0.1.0"
    environment: str = Field(
        default="development",
        validation_alias=AliasChoices("AETHER_ENV", "ENV"),
    )
    host: str = "127.0.0.1"
    port: int = 8765
    log_level: str = "INFO"
    cors_origins: Annotated[list[str], NoDecode] = ["vscode-webview://*"]
    offline_mode: bool = True
    tutorials_enabled: bool = True
    dashboard_enabled: bool = True
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "qwen2.5-coder:3b"
    ollama_fallback_model: str = "qwen2.5:1.5b"
    ollama_timeout_seconds: float = 120

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()

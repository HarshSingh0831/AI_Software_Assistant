import pytest
from app.core.config import Settings


def test_aether_environment_variable_is_loaded(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AETHER_ENV", "test")

    assert Settings().environment == "test"

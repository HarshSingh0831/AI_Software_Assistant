from uuid import uuid4

from app.main import app
from fastapi.testclient import TestClient


def test_session_returns_capabilities_without_enabling_monitoring() -> None:
    session_id = str(uuid4())
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/sessions",
            headers={"Idempotency-Key": session_id},
            json={
                "schema_version": "0.1.0",
                "session_id": session_id,
                "client": "vscode",
                "client_version": "0.2.0",
                "ai_provider": "disabled",
                "privacy_mode": "local-only",
            },
        )

    assert response.status_code == 200
    payload = response.json()
    assert payload["session_id"] == session_id
    assert payload["capabilities"]["monitoring_enabled"] is False
    assert payload["capabilities"]["mock_assistance"] is True
    assert len(payload["recommendations"]) == 2


def test_session_requires_idempotency_key() -> None:
    session_id = str(uuid4())
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/sessions",
            json={
                "schema_version": "0.1.0",
                "session_id": session_id,
                "client": "vscode",
                "client_version": "0.2.0",
                "ai_provider": "disabled",
                "privacy_mode": "local-only",
            },
        )

    assert response.status_code == 422

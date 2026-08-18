from app.main import app
from fastapi.testclient import TestClient


def context_packet(*, monitoring_enabled: bool = True) -> dict[str, object]:
    return {
        "schema_version": "0.1.0",
        "request_type": "explain_error",
        "language": "python",
        "file_type": ".py",
        "file_path": "src/search.py",
        "cursor": {"schema_version": "0.1.0", "line": 3, "character": 2},
        "editor_id": "anonymous-editor",
        "selection": 'api_key = "sk_example_secret_123456789"',
        "diagnostics": [
            {
                "schema_version": "0.1.0",
                "severity": "error",
                "message": "token=github_pat_example_123456789",
                "line": 3,
                "source": "python",
            }
        ],
        "workspace_summary": {
            "schema_version": "0.1.0",
            "name": "demo",
            "frameworks": ["fastapi"],
            "top_level_entries": ["src", "tests"],
        },
        "command_usage_counts": {},
        "privacy": {
            "schema_version": "0.1.0",
            "consent": {
                "schema_version": "0.1.0",
                "diagnostics": True,
                "selected_code": True,
                "command_usage": False,
                "learning_analytics": False,
                "cloud_processing": False,
            },
            "monitoring_enabled": monitoring_enabled,
            "redaction_applied": False,
            "content_scope": "selection_and_diagnostics",
        },
    }


def test_context_validation_redacts_secrets() -> None:
    with TestClient(app) as client:
        response = client.post("/api/v1/context/validate", json=context_packet())

    assert response.status_code == 200
    payload = response.json()
    assert payload["accepted"] is True
    assert payload["redaction_count"] == 2
    assert "sk_example" not in payload["packet"]["selection"]
    assert payload["packet"]["privacy"]["redaction_applied"] is True


def test_context_validation_rejects_monitoring_without_consent() -> None:
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/context/validate",
            json=context_packet(monitoring_enabled=False),
        )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "MONITORING_CONSENT_REQUIRED"


def test_context_schema_rejects_content_without_category_consent() -> None:
    packet = context_packet()
    privacy = packet["privacy"]
    assert isinstance(privacy, dict)
    consent = privacy["consent"]
    assert isinstance(consent, dict)
    consent["selected_code"] = False

    with TestClient(app) as client:
        response = client.post("/api/v1/context/validate", json=packet)

    assert response.status_code == 422


def test_context_schema_rejects_secret_file_paths() -> None:
    packet = context_packet()
    packet["file_path"] = ".env.local"

    with TestClient(app) as client:
        response = client.post("/api/v1/context/validate", json=packet)

    assert response.status_code == 422

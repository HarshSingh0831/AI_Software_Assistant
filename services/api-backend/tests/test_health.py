from app.main import app
from fastapi.testclient import TestClient


def test_health_returns_versioned_contract() -> None:
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "schema_version": "0.1.0",
        "status": "ok",
        "service": "aether-api",
        "version": "1.11.0",
    }


def test_root_explains_how_to_use_the_local_api() -> None:
    with TestClient(app) as client:
        response = client.get("/")

    assert response.status_code == 200
    assert response.json() == {
        "service": "aether-api",
        "version": "1.11.0",
        "status": "ok",
        "message": "Aether API is running.",
        "health": "/health",
        "documentation": "/docs",
    }


def test_versioned_health_endpoint_matches_root() -> None:
    with TestClient(app) as client:
        root = client.get("/health")
        versioned = client.get("/api/v1/health")

    assert versioned.status_code == 200
    assert versioned.json() == root.json()

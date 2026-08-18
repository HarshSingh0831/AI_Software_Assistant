from uuid import uuid4

from app.main import app
from app.schemas.tutorial import TutorialGenerateRequest
from app.services import tutorial_engine
from fastapi.testclient import TestClient


def test_five_tutorial_topics_are_complete_and_adaptive() -> None:
    with TestClient(app) as client:
        for topic in ("command-palette", "debugging", "git", "terminal", "shortcuts"):
            response = client.post(
                "/api/v1/tutorials/generate",
                json={
                    "schema_version": "0.1.0",
                    "topic": topic,
                    "skill_level": "advanced",
                },
            )
            assert response.status_code == 200
            tutorial = response.json()
            assert tutorial["skill_level"] == "advanced"
            assert len(tutorial["steps"]) == 3
            assert tutorial["quiz"]["correct_option_id"]
            assert tutorial["voice_text"]


def test_progress_updates_dashboard_history_and_clear_control() -> None:
    session_id = f"test-{uuid4()}"
    with TestClient(app) as client:
        interaction = client.post(
            "/api/v1/recommendations/interaction",
            json={
                "schema_version": "0.1.0",
                "session_id": session_id,
                "recommendation_id": "rec-terminal",
                "recommendation_type": "feature",
                "title": "Use the integrated terminal",
                "summary": "Open the terminal without leaving VS Code.",
                "action": "accepted",
                "topic": "terminal",
                "estimated_actions_saved": 3,
            },
        )
        assert interaction.status_code == 200
        progress = client.post(
            "/api/v1/tutorials/progress",
            json={
                "schema_version": "0.1.0",
                "session_id": session_id,
                "tutorial_id": "vscode-terminal",
                "step": 3,
                "completed": True,
                "quiz_option_id": "correct",
            },
        )
        assert progress.status_code == 200
        summary = client.get("/api/v1/dashboard/summary", params={"session_id": session_id})
        assert summary.status_code == 200
        metrics = summary.json()["summary"]
        assert metrics["recommendations_accepted"] == 1
        assert metrics["tutorials_completed"] == 1
        assert metrics["average_quiz_score"] == 1
        assert "terminal" in metrics["features_learned"]
        history = client.get(
            "/api/v1/recommendations",
            params={"session_id": session_id, "status": "accepted"},
        )
        assert len(history.json()) == 1
        deleted = client.delete("/api/v1/user/data", params={"session_id": session_id})
        assert deleted.json()["records_deleted"] >= 2
        cleared = client.get("/api/v1/dashboard/summary", params={"session_id": session_id})
        assert cleared.json()["summary"]["tutorials_completed"] == 0


def test_correlation_id_is_echoed() -> None:
    with TestClient(app) as client:
        response = client.get("/health", headers={"X-Correlation-ID": "phase-10-demo"})
    assert response.headers["X-Correlation-ID"] == "phase-10-demo"


def test_arbitrary_topic_tutorial_uses_official_documentation(monkeypatch) -> None:
    async def fake_docs(_: str):
        return [
            {
                "title": "Profiles in Visual Studio Code",
                "url": "https://code.visualstudio.com/docs/configure/profiles",
                "sections": [
                    (
                        "p",
                        "Profiles let you create sets of customizations and "
                        "quickly switch between them.",
                    ),
                    ("p", "Create a profile from the Manage gear menu and choose Profiles."),
                    ("p", "Export a profile when you want to share the configured workflow."),
                ],
            }
        ]

    monkeypatch.setattr(tutorial_engine, "find_official_documentation", fake_docs)
    import asyncio

    tutorial = asyncio.run(
        tutorial_engine.generate_any_tutorial(
            TutorialGenerateRequest(topic="Profiles", skill_level="beginner")
        )
    )

    assert tutorial.title == "Learn Profiles"
    assert len(tutorial.steps) == 3
    assert tutorial.sources[0].url.startswith("https://code.visualstudio.com/docs/")

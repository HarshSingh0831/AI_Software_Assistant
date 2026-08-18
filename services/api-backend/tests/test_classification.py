import pytest
from app.schemas.classification import (
    AssistanceRoute,
    ClassificationRequest,
    SkillLevel,
)
from app.schemas.context import ContextPacket, RequestType
from app.services.context_classifier import classify_context


def packet(
    request_type: RequestType,
    *,
    selection: str | None = None,
    diagnostic: str | None = None,
) -> ContextPacket:
    return ContextPacket.model_validate(
        {
            "schema_version": "0.1.0",
            "request_type": request_type,
            "language": "python",
            "file_type": ".py",
            "file_path": "app/main.py",
            "editor_id": "editor",
            "selection": selection,
            "diagnostics": (
                [
                    {
                        "schema_version": "0.1.0",
                        "severity": "error",
                        "message": diagnostic,
                        "source": "python",
                    },
                    {
                        "schema_version": "0.1.0",
                        "severity": "error",
                        "message": diagnostic,
                        "source": "python",
                    },
                ]
                if diagnostic
                else []
            ),
            "workspace_summary": {
                "schema_version": "0.1.0",
                "frameworks": ["fastapi"],
                "top_level_entries": ["app", "tests"],
            },
            "command_usage_counts": {},
            "privacy": {
                "schema_version": "0.1.0",
                "consent": {
                    "schema_version": "0.1.0",
                    "diagnostics": bool(diagnostic),
                    "selected_code": bool(selection),
                    "command_usage": False,
                    "learning_analytics": False,
                    "cloud_processing": False,
                },
                "monitoring_enabled": True,
                "redaction_applied": False,
                "content_scope": "selection_and_diagnostics",
            },
        }
    )


@pytest.mark.parametrize(
    ("request_type", "question", "selection", "diagnostic", "expected_intent", "route"),
    [
        (
            "explain_error",
            None,
            None,
            "NameError: value is not defined",
            "explain_error",
            "analysis",
        ),
        ("improve_code", None, "def f(x): return x", None, "improve_code", "analysis"),
        (
            "analyze_algorithm",
            "What is the time complexity?",
            "for x in a:\n for y in a: pass",
            None,
            "analyze_algorithm",
            "analysis",
        ),
        (
            "recommend_feature",
            "Is there a VS Code shortcut for rename?",
            None,
            None,
            "recommend_feature",
            "rag",
        ),
        ("start_tutorial", "Teach me debugging", None, None, "start_tutorial", "tutorial"),
        (
            "general_question",
            "How do I open the terminal?",
            None,
            None,
            "general_question",
            "rag",
        ),
        (
            "improve_code",
            "Optimize this algorithm",
            "items = list(data)",
            None,
            "analyze_algorithm",
            "analysis",
        ),
        ("general_question", None, None, None, "general_question", "clarification"),
        ("explain_error", "Why did this fail?", None, "TypeError", "explain_error", "analysis"),
        (
            "recommend_feature",
            "What command opens settings?",
            None,
            None,
            "recommend_feature",
            "rag",
        ),
    ],
)
def test_curated_routing_set(
    request_type: str,
    question: str | None,
    selection: str | None,
    diagnostic: str | None,
    expected_intent: str,
    route: str,
) -> None:
    result = classify_context(
        ClassificationRequest(
            context=packet(RequestType(request_type), selection=selection, diagnostic=diagnostic),
            user_question=question,
            skill_level=SkillLevel.BEGINNER,
        )
    )

    assert result.intent == expected_intent
    assert result.route == route


def test_diagnostics_are_deduplicated_and_beginner_mode_is_explicit() -> None:
    result = classify_context(
        ClassificationRequest(
            context=packet(RequestType.EXPLAIN_ERROR, diagnostic="SyntaxError"),
            skill_level=SkillLevel.BEGINNER,
        )
    )

    assert len(result.grouped_diagnostics) == 1
    assert result.response_mode == "explain_with_steps"
    assert result.confidence >= 0.85
    assert result.route == AssistanceRoute.ANALYSIS

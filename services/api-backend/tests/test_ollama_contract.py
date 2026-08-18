from datetime import UTC, datetime

from app.schemas.ollama import AnalysisTask, ClaimKind, ModelFinding, OllamaChatRequest
from app.schemas.understanding import Evidence, EvidenceCategory
from app.services.ollama import (
    TOKEN_LIMITS,
    ModelAnalysis,
    _content_hash,
    _ollama_output_schema,
    _parse_analysis,
    _static_analysis,
    _validate_citations,
)


def test_task_specific_output_limits() -> None:
    assert TOKEN_LIMITS == {
        AnalysisTask.AUTOMATIC_REVIEW: 256,
        AnalysisTask.MANUAL_FILE_REVIEW: 1024,
        AnalysisTask.WORKSPACE_REVIEW: 2048,
    }


def test_content_hash_uses_file_content_not_question() -> None:
    first = OllamaChatRequest(question="Review naming")
    second = OllamaChatRequest(question="Review complexity")

    assert _content_hash(first) == _content_hash(second)


def test_static_fallback_is_structured() -> None:
    request = OllamaChatRequest(
        question="Analyze this nested loop",
        task=AnalysisTask.AUTOMATIC_REVIEW,
    )
    analysis = _static_analysis(request)

    assert analysis.inferred_intent
    assert analysis.findings
    assert analysis.assumptions
    assert analysis.recommendations
    assert 0 <= analysis.confidence <= 1


def test_minor_model_schema_omissions_are_normalized() -> None:
    analysis = _parse_analysis(
        '{"intent":"Find a user", "current_complexity":"O(n)", '
        '"confidence":85, "recommendations":"Use a map for repeated lookup"}'
    )

    assert analysis.inferred_intent == "Find a user"
    assert analysis.time_complexity == "O(n)"
    assert analysis.recommendations == ["Use a map for repeated lookup"]
    assert analysis.confidence == 0.85


def test_model_citations_reject_invented_ids_and_mark_unsupported_claims() -> None:
    evidence = Evidence(
        evidence_id="static-1",
        source="Python AST",
        category=EvidenceCategory.STATIC,
        claim="Parsed assignment",
        value="user_age = 10",
        value_type="syntax",
        confidence=1,
        timestamp=datetime.now(UTC),
        authority=100,
    )
    request = OllamaChatRequest(question="Review", evidence=[evidence])
    analysis = ModelAnalysis(
        inferred_intent="Assign an age",
        findings=[
            ModelFinding(
                claim="The assignment initializes user_age",
                evidence_ids=["static-1", "invented-9"],
                kind=ClaimKind.FACT,
                confidence=0.9,
            ),
            ModelFinding(
                claim="This always authorizes an administrator",
                evidence_ids=["static-1"],
                kind=ClaimKind.INFERENCE,
                confidence=0.9,
            ),
        ],
    )
    validated = _validate_citations(analysis, request)
    assert validated.findings[0].evidence_ids == ["static-1"]
    assert validated.findings[0].kind == ClaimKind.FACT
    assert validated.findings[1].kind == ClaimKind.ASSUMPTION
    assert validated.findings[1].confidence == 0.5


def test_ollama_schema_is_flat_and_grammar_compatible() -> None:
    schema = _ollama_output_schema()
    encoded = str(schema)
    assert "$defs" not in encoded
    assert "$ref" not in encoded
    assert schema["type"] == "object"

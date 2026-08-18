import numpy as np
from app.schemas.assistance import AssistanceResponse
from app.services.assistance import _review_code
from app.services.knowledge_retriever import KnowledgeRetriever


class FakeModel:
    def encode(self, _: list[str], **__: object) -> np.ndarray:
        return np.array([[1.0, 0.0]], dtype="float32")


def test_retrieval_citations_only_reference_returned_evidence() -> None:
    chunks = [
        {
            "id": "chunk-1",
            "title": "Debugging",
            "heading": "Breakpoints",
            "text": "Set a breakpoint and start the debugger.",
            "url": "https://code.visualstudio.com/docs/editor/debugging",
            "topic": "debugging",
            "product_version": "1.127",
        }
    ]
    retriever = KnowledgeRetriever(chunks, np.array([[1.0, 0.0]], dtype="float32"), FakeModel())  # type: ignore[arg-type]
    result = retriever.search("How do I set a breakpoint?", topic="debugging")

    assert result.reliable
    assert {citation.chunk_id for citation in result.citations} == {
        evidence.chunk_id for evidence in result.evidence
    }


def test_unknown_metadata_returns_safe_fallback_without_citations() -> None:
    retriever = KnowledgeRetriever([], np.empty((0, 2), dtype="float32"), FakeModel())  # type: ignore[arg-type]
    result = retriever.search("unsupported question", topic="unknown")

    assert not result.reliable
    assert result.citations == []
    assert result.fallback_message


def test_assistance_contract_requires_approval() -> None:
    field = AssistanceResponse.model_fields["requires_user_approval"]
    assert field.default is True


def test_full_file_review_reports_structural_and_safety_findings() -> None:
    source = "def run():\n                eval(user_input)\nexcept:\n    pass\n# TODO fix"
    findings = _review_code(source, "python")

    assert any("deep nesting" in finding for finding in findings)
    assert any("bare except" in finding for finding in findings)
    assert any("eval/exec" in finding for finding in findings)
    assert any("TODO/FIXME" in finding for finding in findings)

from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import Field

from app.schemas.base import AetherSchema


class EvidenceCategory(StrEnum):
    STATIC = "static"
    RUNTIME = "runtime"
    DIAGNOSTIC = "diagnostic"
    TEST = "test"
    DOCUMENTATION = "documentation"
    SCHEMA = "schema"
    USER_CONTEXT = "user-context"
    MODEL_INFERENCE = "model-inference"


class Evidence(AetherSchema):
    evidence_id: str
    source: str
    category: EvidenceCategory
    file: str | None = None
    line: int | None = Field(default=None, ge=1)
    claim: str
    value: Any = None
    value_type: str = "unknown"
    confidence: float = Field(ge=0, le=1)
    timestamp: datetime
    sensitivity: str = "public"
    authority: int = Field(ge=0, le=100)


class SyntaxNode(AetherSchema):
    kind: str
    line: int = Field(ge=1)
    end_line: int | None = Field(default=None, ge=1)
    name: str | None = None
    text: str = ""
    complete: bool = True


class Symbol(AetherSchema):
    name: str
    kind: str
    line: int = Field(ge=1)
    inferred_type: str = "unknown"
    static_value: Any = None
    value_known: bool = False
    definitions: list[int] = Field(default_factory=list)
    references: list[int] = Field(default_factory=list)
    assignment_history: list[Any] = Field(default_factory=list)
    business_meaning: str | None = None


class Relationship(AetherSchema):
    kind: str
    source: str
    target: str
    line: int | None = None


class DocumentationEvidence(AetherSchema):
    title: str
    source: str
    url: str | None = None
    excerpt: str
    evidence_id: str


class Recommendation(AetherSchema):
    message: str
    evidence_ids: list[str]
    confidence: float = Field(ge=0, le=1)
    producer: str
    assumption: bool = False


class Conflict(AetherSchema):
    claim: str
    evidence_ids: list[str]
    resolution: str


class ComplexityConfidence(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    UNKNOWN = "unknown"


class ComplexityResult(AetherSchema):
    time: str
    space: str
    confidence: ComplexityConfidence
    reasoning: str
    assumptions: list[str] = Field(default_factory=list)


class UnderstandingRequest(AetherSchema):
    file: str = Field(max_length=500)
    language: str = Field(max_length=50)
    content: str = Field(max_length=200_000)
    document_version: int = Field(default=0, ge=0)
    diagnostics: list[dict[str, Any]] = Field(default_factory=list, max_length=100)
    project_context: dict[str, Any] | None = None
    runtime_evidence: list[dict[str, Any]] = Field(default_factory=list, max_length=100)
    test_evidence: list[dict[str, Any]] = Field(default_factory=list, max_length=100)


class UnderstandingResponse(AetherSchema):
    file: str
    language: str
    content_hash: str
    document_version: int
    parser: str
    incomplete: bool
    cached: bool = False
    syntax: list[SyntaxNode]
    symbols: list[Symbol]
    relationships: list[Relationship]
    documentation: list[DocumentationEvidence]
    evidence: list[Evidence]
    recommendations: list[Recommendation]
    conflicts: list[Conflict]
    time_complexity: str
    space_complexity: str
    complexity: ComplexityResult
    model_provenance: list[str]
    permissions_required: list[str]

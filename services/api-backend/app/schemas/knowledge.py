from pydantic import Field

from app.schemas.base import AetherSchema


class KnowledgeSearchRequest(AetherSchema):
    query: str = Field(min_length=3, max_length=2_000)
    topic: str | None = Field(default=None, max_length=100)
    product_version: str | None = Field(default=None, max_length=30)
    top_k: int = Field(default=5, ge=1, le=10)


class EvidenceChunk(AetherSchema):
    chunk_id: str
    title: str
    heading: str
    excerpt: str
    url: str
    topic: str
    product_version: str
    score: float = Field(ge=0, le=1)


class Citation(AetherSchema):
    title: str
    url: str
    chunk_id: str


class KnowledgeSearchResponse(AetherSchema):
    query: str
    reliable: bool
    confidence: float = Field(ge=0, le=1)
    evidence: list[EvidenceChunk]
    citations: list[Citation]
    fallback_message: str | None = None

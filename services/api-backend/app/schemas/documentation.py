from pydantic import Field

from app.schemas.base import AetherSchema


class DocumentationRecord(AetherSchema):
    document_id: str
    title: str
    url: str
    version: str | None = None
    passage: str
    retrieved_at: str
    content_hash: str
    version_mismatch: bool = False


class OfficialDocumentationRequest(AetherSchema):
    language: str = Field(min_length=1, max_length=50)
    topic: str = Field(min_length=1, max_length=200)
    requested_version: str | None = Field(default=None, max_length=50)
    external_retrieval_permitted: bool = False

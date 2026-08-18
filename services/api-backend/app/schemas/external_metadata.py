from typing import Any

from pydantic import Field

from app.schemas.base import AetherSchema
from app.schemas.understanding import Evidence, Relationship


class DatabaseMetadataRequest(AetherSchema):
    approved: bool = False
    source: str = Field(min_length=1, max_length=200)
    tables: list[dict[str, Any]] = Field(default_factory=list, max_length=500)


class DatabaseMetadataResponse(AetherSchema):
    relationships: list[Relationship]
    evidence: list[Evidence]

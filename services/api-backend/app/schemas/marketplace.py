from datetime import datetime

from pydantic import Field

from app.schemas.base import AetherSchema


class MarketplaceSearchRequest(AetherSchema):
    query: str = Field(default="", max_length=200)
    page: int = Field(default=1, ge=1, le=100)
    page_size: int = Field(default=20, ge=1, le=50)
    language: str | None = Field(default=None, max_length=100)
    project_type: str | None = Field(default=None, max_length=100)
    vscode_version: str | None = Field(default=None, max_length=30)


class ExtensionTrust(AetherSchema):
    level: str
    publisher_verified: bool
    domain_verified: bool
    marketplace_validated: bool
    warnings: list[str]


class MarketplaceExtension(AetherSchema):
    extension_id: str
    name: str
    display_name: str
    publisher: str
    publisher_display_name: str
    description: str
    version: str
    last_updated: datetime
    installs: int = Field(ge=0)
    downloads: int = Field(ge=0)
    average_rating: float | None = Field(default=None, ge=0, le=5)
    rating_count: int = Field(ge=0)
    pricing: str
    engine: str | None = None
    compatible: bool | None = None
    categories: list[str]
    tags: list[str]
    features_url: str
    changelog_url: str
    marketplace_url: str
    trust: ExtensionTrust
    recommendation_reasons: list[str]


class MarketplaceSearchResponse(AetherSchema):
    query: str
    page: int
    page_size: int
    total_count: int = Field(ge=0)
    results: list[MarketplaceExtension]
    live: bool = True
    source: str = "Microsoft Visual Studio Marketplace"
    notice: str

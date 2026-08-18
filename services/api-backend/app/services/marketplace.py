from __future__ import annotations

import re
from typing import Any

import httpx

from app.schemas.marketplace import (
    ExtensionTrust,
    MarketplaceExtension,
    MarketplaceSearchRequest,
    MarketplaceSearchResponse,
)

MARKETPLACE_QUERY_URL = "https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery"
MARKETPLACE_ITEM_URL = "https://marketplace.visualstudio.com/items?itemName="
QUERY_FLAGS = 914


async def search_marketplace(
    request: MarketplaceSearchRequest,
) -> MarketplaceSearchResponse:
    search_text = " ".join(
        value for value in (request.query, request.language, request.project_type) if value
    ).strip()
    criteria: list[dict[str, object]] = [{"filterType": 8, "value": "Microsoft.VisualStudio.Code"}]
    if search_text:
        criteria.append({"filterType": 10, "value": search_text})
    payload = {
        "filters": [
            {
                "criteria": criteria,
                "pageNumber": request.page,
                "pageSize": request.page_size,
                "sortBy": 4,
                "sortOrder": 0,
            }
        ],
        "assetTypes": [],
        "flags": QUERY_FLAGS,
    }
    async with httpx.AsyncClient(timeout=12, follow_redirects=True) as client:
        response = await client.post(
            MARKETPLACE_QUERY_URL,
            headers={"Accept": "application/json;api-version=7.2-preview.1"},
            json=payload,
        )
        response.raise_for_status()
    data = response.json()
    result = data.get("results", [{}])[0]
    total = _total_count(result)
    extensions = [_parse_extension(item, request) for item in result.get("extensions", [])]
    return MarketplaceSearchResponse(
        query=request.query,
        page=request.page,
        page_size=request.page_size,
        total_count=total,
        results=extensions,
        notice=(
            "Live Marketplace metadata can change. Trust signals are advisory; "
            "review the publisher, README, changelog, and source before installation."
        ),
    )


def _parse_extension(
    item: dict[str, Any], request: MarketplaceSearchRequest
) -> MarketplaceExtension:
    publisher = item.get("publisher", {})
    latest = item.get("versions", [{}])[0]
    properties = {prop.get("key"): prop.get("value") for prop in latest.get("properties", [])}
    statistics = {
        stat.get("statisticName"): stat.get("value", 0) for stat in item.get("statistics", [])
    }
    extension_id = f"{publisher.get('publisherName', '')}.{item.get('extensionName', '')}"
    publisher_verified = "verified" in str(publisher.get("flags", "")).lower()
    domain_verified = bool(publisher.get("isDomainVerified"))
    validated = "validated" in str(item.get("flags", "")).lower()
    warnings = _security_warnings(properties, publisher_verified, validated)
    trust_level = (
        "verified"
        if publisher_verified and domain_verified and validated
        else "review" if validated else "caution"
    )
    engine = properties.get("Microsoft.VisualStudio.Code.Engine")
    marketplace_url = f"{MARKETPLACE_ITEM_URL}{extension_id}"
    return MarketplaceExtension(
        extension_id=extension_id,
        name=item.get("extensionName", ""),
        display_name=item.get("displayName", item.get("extensionName", "")),
        publisher=publisher.get("publisherName", ""),
        publisher_display_name=publisher.get("displayName", ""),
        description=item.get("shortDescription", ""),
        version=latest.get("version", "unknown"),
        last_updated=item.get("lastUpdated"),
        installs=int(statistics.get("install", 0)),
        downloads=int(statistics.get("downloadCount", 0)),
        average_rating=statistics.get("averagerating"),
        rating_count=int(statistics.get("ratingcount", 0)),
        pricing=properties.get("Microsoft.VisualStudio.Services.Content.Pricing", "Free"),
        engine=engine,
        compatible=_compatible(engine, request.vscode_version),
        categories=_split(properties.get("Microsoft.VisualStudio.Services.Categories")),
        tags=_split(properties.get("Microsoft.VisualStudio.Services.Tags")),
        features_url=marketplace_url,
        changelog_url=f"{marketplace_url}&ssr=false#changelog",
        marketplace_url=marketplace_url,
        trust=ExtensionTrust(
            level=trust_level,
            publisher_verified=publisher_verified,
            domain_verified=domain_verified,
            marketplace_validated=validated,
            warnings=warnings,
        ),
        recommendation_reasons=_recommendation_reasons(item, request),
    )


def _security_warnings(
    properties: dict[str, Any], publisher_verified: bool, validated: bool
) -> list[str]:
    warnings = [
        "Extensions may execute code with your VS Code user permissions; review before installing."
    ]
    if not publisher_verified:
        warnings.append("Publisher identity is not marked verified by the Marketplace.")
    if not validated:
        warnings.append("Marketplace validation status was not present.")
    if properties.get("Microsoft.VisualStudio.Code.ExtensionDependencies"):
        warnings.append("This extension declares additional extension dependencies.")
    if properties.get("Microsoft.VisualStudio.Code.ExtensionPack"):
        warnings.append("Installing this extension pack can install multiple extensions.")
    return warnings


def _recommendation_reasons(item: dict[str, Any], request: MarketplaceSearchRequest) -> list[str]:
    haystack = f"{item.get('displayName', '')} {item.get('shortDescription', '')}".lower()
    reasons = []
    if request.language and request.language.lower() in haystack:
        reasons.append(f"Matches the active {request.language} language.")
    if request.project_type and request.project_type.lower() in haystack:
        reasons.append(f"Matches the detected {request.project_type} project type.")
    if request.query:
        reasons.append("Matches your live Marketplace search.")
    return reasons


def _compatible(engine: str | None, current: str | None) -> bool | None:
    if not engine or not current:
        return None
    minimum = re.search(r"(\d+)\.(\d+)", engine)
    installed = re.search(r"(\d+)\.(\d+)", current)
    if not minimum or not installed:
        return None
    return tuple(map(int, installed.groups())) >= tuple(map(int, minimum.groups()))


def _split(value: str | None) -> list[str]:
    return [item.strip() for item in (value or "").split(",") if item.strip()]


def _total_count(result: dict[str, Any]) -> int:
    for metadata in result.get("resultMetadata", []):
        if metadata.get("metadataType") == "ResultCount":
            for item in metadata.get("metadataItems", []):
                if item.get("name") == "TotalCount":
                    return int(item.get("count", 0))
    return len(result.get("extensions", []))

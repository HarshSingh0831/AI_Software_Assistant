from app.schemas.marketplace import MarketplaceSearchRequest
from app.services.marketplace import _parse_extension


def test_marketplace_result_preserves_verified_metadata_and_safety_warnings() -> None:
    result = _parse_extension(
        {
            "publisher": {
                "publisherName": "ms-python",
                "displayName": "Microsoft",
                "flags": "verified",
                "isDomainVerified": True,
            },
            "extensionName": "python",
            "displayName": "Python",
            "shortDescription": "Python language support",
            "flags": "validated, public",
            "lastUpdated": "2026-07-30T11:10:06.017Z",
            "versions": [
                {
                    "version": "2026.7.1",
                    "properties": [
                        {
                            "key": "Microsoft.VisualStudio.Code.Engine",
                            "value": "^1.95.0",
                        },
                        {
                            "key": "Microsoft.VisualStudio.Services.Content.Pricing",
                            "value": "Free",
                        },
                    ],
                }
            ],
            "statistics": [
                {"statisticName": "install", "value": 1000},
                {"statisticName": "averagerating", "value": 4.5},
                {"statisticName": "ratingcount", "value": 20},
            ],
        },
        MarketplaceSearchRequest(query="python", language="python", vscode_version="1.131.0"),
    )

    assert result.extension_id == "ms-python.python"
    assert result.trust.level == "verified"
    assert result.compatible is True
    assert result.average_rating == 4.5
    assert result.pricing == "Free"
    assert result.recommendation_reasons
    assert result.trust.warnings


def test_unverified_publishers_are_never_presented_as_trusted() -> None:
    result = _parse_extension(
        {
            "publisher": {"publisherName": "unknown", "displayName": "Unknown"},
            "extensionName": "tool",
            "displayName": "Tool",
            "shortDescription": "A tool",
            "flags": "public",
            "lastUpdated": "2026-07-30T11:10:06.017Z",
            "versions": [{"version": "1.0.0", "properties": []}],
            "statistics": [],
        },
        MarketplaceSearchRequest(query="tool"),
    )

    assert result.trust.level == "caution"
    assert any("not marked verified" in warning for warning in result.trust.warnings)

from typing import Literal

from app.schemas.base import AetherSchema


class HealthResponse(AetherSchema):
    status: Literal["ok"]
    service: str
    version: str

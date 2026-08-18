from pydantic import BaseModel, ConfigDict


class AetherSchema(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    schema_version: str = "0.1.0"

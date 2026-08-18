from dataclasses import asdict, dataclass


@dataclass(frozen=True)
class SourceRecord:
    id: str
    title: str
    url: str
    topic: str
    product_version: str
    source_quality: str = "official"
    license_status: str = "documentation-use-review"


@dataclass(frozen=True)
class Section:
    heading: str
    content: str


@dataclass(frozen=True)
class KnowledgeChunk:
    id: str
    source_id: str
    title: str
    heading: str
    text: str
    url: str
    topic: str
    product_version: str
    source_quality: str
    retrieved_at: str
    content_hash: str
    license_status: str

    def as_dict(self) -> dict[str, str]:
        return asdict(self)

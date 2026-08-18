import hashlib
import json
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path

from aether_knowledge.chunking import chunk_sections
from aether_knowledge.cleaning import clean_sections
from aether_knowledge.loaders import fetch_url, load_content
from aether_knowledge.models import KnowledgeChunk
from aether_knowledge.registry import load_registry


def ingest(registry_path: Path, output_root: Path) -> dict[str, object]:
    sources = load_registry(registry_path)
    retrieved_at = datetime.now(UTC).isoformat()
    chunks: list[KnowledgeChunk] = []
    rejected: list[dict[str, str]] = []
    seen_hashes: set[str] = set()
    duplicates_removed = 0
    source_manifest: list[dict[str, str]] = []
    for source in sources:
        try:
            content, content_type = fetch_url(source.url)
            source_hash = digest(content)
            source_manifest.append(
                {
                    **asdict(source),
                    "retrieved_at": retrieved_at,
                    "content_hash": source_hash,
                    "content_type": content_type,
                    "ingestion_status": "accepted",
                }
            )
            sections = chunk_sections(
                clean_sections(load_content(content, content_type, source.url))
            )
            for index, section in enumerate(sections):
                content_hash = digest(section.content.encode())
                if content_hash in seen_hashes:
                    duplicates_removed += 1
                    continue
                seen_hashes.add(content_hash)
                chunks.append(
                    KnowledgeChunk(
                        id=f"{source.id}-{index:04d}",
                        source_id=source.id,
                        title=source.title,
                        heading=section.heading,
                        text=section.content,
                        url=source.url,
                        topic=source.topic,
                        product_version=source.product_version,
                        source_quality=source.source_quality,
                        retrieved_at=retrieved_at,
                        content_hash=content_hash,
                        license_status=source.license_status,
                    )
                )
        except Exception as error:  # source isolation is required for batch ingestion
            rejected.append({"source_id": source.id, "url": source.url, "reason": str(error)})

    output_root.mkdir(parents=True, exist_ok=True)
    (output_root / "processed").mkdir(exist_ok=True)
    (output_root / "manifests").mkdir(exist_ok=True)
    (output_root / "rejected").mkdir(exist_ok=True)
    write_jsonl(output_root / "processed" / "chunks.jsonl", [item.as_dict() for item in chunks])
    (output_root / "manifests" / "sources.json").write_text(
        json.dumps(source_manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (output_root / "rejected" / "sources.json").write_text(
        json.dumps(rejected, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    report: dict[str, object] = {
        "corpus_version": "0.1.0",
        "generated_at": retrieved_at,
        "registered_sources": len(sources),
        "accepted_sources": len(source_manifest),
        "rejected_sources": len(rejected),
        "chunks": len(chunks),
        "topics": sorted({item.topic for item in chunks}),
        "duplicate_chunks_removed": duplicates_removed,
    }
    (output_root / "ingestion-report.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    return report


def digest(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def write_jsonl(path: Path, rows: list[dict[str, str]]) -> None:
    path.write_text(
        "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
        encoding="utf-8",
    )

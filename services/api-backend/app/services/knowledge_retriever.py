from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

import faiss
import numpy as np
from sentence_transformers import SentenceTransformer

from app.schemas.knowledge import Citation, EvidenceChunk, KnowledgeSearchResponse

REPO_ROOT = Path(__file__).resolve().parents[4]
CORPUS_PATH = REPO_ROOT / "knowledge_base/vscode/processed/chunks.jsonl"
INDEX_DIR = REPO_ROOT / "knowledge_base/vscode/index"
MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
RELIABILITY_THRESHOLD = 0.34
TOKEN_PATTERN = re.compile(r"[a-z0-9][a-z0-9_-]+")


def _tokens(value: str) -> set[str]:
    return set(TOKEN_PATTERN.findall(value.lower()))


def _lexical_score(query: str, text: str) -> float:
    query_tokens = _tokens(query)
    if not query_tokens:
        return 0.0
    return len(query_tokens & _tokens(text)) / len(query_tokens)


class KnowledgeRetriever:
    def __init__(
        self,
        chunks: list[dict[str, Any]],
        embeddings: np.ndarray,
        model: SentenceTransformer,
    ) -> None:
        self.chunks = chunks
        self.embeddings = np.asarray(embeddings, dtype="float32")
        self.model = model

    @classmethod
    def load(cls) -> KnowledgeRetriever:
        chunks = [
            json.loads(line)
            for line in CORPUS_PATH.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]
        embeddings = np.load(INDEX_DIR / "embeddings.npy")
        manifest = json.loads((INDEX_DIR / "manifest.json").read_text(encoding="utf-8"))
        return cls(
            chunks,
            embeddings,
            SentenceTransformer(manifest["embedding_model"], local_files_only=True),
        )

    def search(
        self,
        query: str,
        *,
        topic: str | None = None,
        product_version: str | None = None,
        top_k: int = 5,
    ) -> KnowledgeSearchResponse:
        eligible = [
            index
            for index, chunk in enumerate(self.chunks)
            if (topic is None or chunk["topic"] == topic)
            and (product_version is None or chunk["product_version"] == product_version)
        ]
        if not eligible:
            return self._fallback(query, "No knowledge matched the requested metadata filters.")

        query_vector = self.model.encode(
            [query], normalize_embeddings=True, convert_to_numpy=True
        ).astype("float32")
        subset = self.embeddings[eligible]
        index = faiss.IndexFlatIP(subset.shape[1])
        index.add(subset)
        limit = min(max(top_k * 4, 12), len(eligible))
        semantic_scores, positions = index.search(query_vector, limit)

        ranked: list[tuple[float, dict[str, Any]]] = []
        for semantic, position in zip(semantic_scores[0], positions[0], strict=True):
            if position < 0:
                continue
            chunk = self.chunks[eligible[int(position)]]
            lexical = _lexical_score(query, f"{chunk['title']} {chunk['heading']} {chunk['text']}")
            score = max(0.0, min(1.0, (float(semantic) * 0.82) + (lexical * 0.18)))
            ranked.append((score, chunk))

        # Keyword fallback can rescue exact terms missed by semantic retrieval.
        if ranked and ranked[0][0] < RELIABILITY_THRESHOLD:
            keyword_ranked = sorted(
                (
                    (
                        _lexical_score(
                            query,
                            " ".join(
                                (
                                    self.chunks[i]["title"],
                                    self.chunks[i]["heading"],
                                    self.chunks[i]["text"],
                                )
                            ),
                        ),
                        self.chunks[i],
                    )
                    for i in eligible
                ),
                key=lambda item: item[0],
                reverse=True,
            )
            ranked.extend((score * 0.75, chunk) for score, chunk in keyword_ranked[:top_k])

        deduplicated: dict[str, tuple[float, dict[str, Any]]] = {}
        for score, chunk in sorted(ranked, key=lambda item: item[0], reverse=True):
            deduplicated.setdefault(chunk["id"], (score, chunk))
        selected = list(deduplicated.values())[:top_k]
        confidence = selected[0][0] if selected else 0.0
        if confidence < RELIABILITY_THRESHOLD:
            return self._fallback(
                query,
                "I could not find reliable evidence in the approved knowledge base.",
            )

        evidence = [
            EvidenceChunk(
                chunk_id=chunk["id"],
                title=chunk["title"],
                heading=chunk["heading"],
                excerpt=chunk["text"][:700],
                url=chunk["url"],
                topic=chunk["topic"],
                product_version=chunk["product_version"],
                score=round(score, 4),
            )
            for score, chunk in selected
        ]
        citations = [
            Citation(title=item.title, url=item.url, chunk_id=item.chunk_id) for item in evidence
        ]
        return KnowledgeSearchResponse(
            query=query,
            reliable=True,
            confidence=round(confidence, 4),
            evidence=evidence,
            citations=citations,
        )

    @staticmethod
    def _fallback(query: str, message: str) -> KnowledgeSearchResponse:
        return KnowledgeSearchResponse(
            query=query,
            reliable=False,
            confidence=0,
            evidence=[],
            citations=[],
            fallback_message=message,
        )


@lru_cache(maxsize=1)
def get_retriever() -> KnowledgeRetriever:
    return KnowledgeRetriever.load()

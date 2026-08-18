"""Build the local Phase 6 sentence-transformer/FAISS knowledge index."""

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

import faiss
import numpy as np
from sentence_transformers import SentenceTransformer

REPO_ROOT = Path(__file__).resolve().parents[3]
CORPUS = REPO_ROOT / "knowledge_base/vscode/processed/chunks.jsonl"
OUTPUT = REPO_ROOT / "knowledge_base/vscode/index"
MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"


def main() -> int:
    chunks = [
        json.loads(line) for line in CORPUS.read_text(encoding="utf-8").splitlines() if line.strip()
    ]
    if not chunks:
        raise RuntimeError("The approved chunk corpus is empty.")
    model = SentenceTransformer(MODEL_NAME)
    texts = [f"{item['title']}\n{item['heading']}\n{item['text']}" for item in chunks]
    embeddings = model.encode(
        texts,
        batch_size=32,
        show_progress_bar=True,
        normalize_embeddings=True,
        convert_to_numpy=True,
    ).astype("float32")
    index = faiss.IndexFlatIP(embeddings.shape[1])
    index.add(embeddings)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    np.save(OUTPUT / "embeddings.npy", embeddings)
    faiss.write_index(index, str(OUTPUT / "faiss.index"))
    (OUTPUT / "manifest.json").write_text(
        json.dumps(
            {
                "schema_version": "0.1.0",
                "embedding_model": MODEL_NAME,
                "distance": "cosine_via_normalized_inner_product",
                "chunk_count": len(chunks),
                "dimensions": int(embeddings.shape[1]),
                "built_at": datetime.now(UTC).isoformat(),
                "corpus": str(CORPUS.relative_to(REPO_ROOT)).replace("\\", "/"),
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Built {len(chunks)} embeddings ({embeddings.shape[1]} dimensions).")
    return 0


if __name__ == "__main__":
    sys.exit(main())

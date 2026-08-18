# Phase 6–7 verification

## Phase 6: grounded retrieval

- Corpus: 219 approved chunks from 10 official VS Code sources.
- Embeddings: `sentence-transformers/all-MiniLM-L6-v2`, 384 dimensions.
- Vector search: FAISS normalized inner product (cosine similarity).
- Retrieval: metadata pre-filtering, semantic retrieval, lexical reranking/fallback.
- Reliability threshold: 0.34; lower-confidence requests return no evidence or citations.
- Evaluation: 50 curated questions across 10 topics.
- Result: 48/50 questions returned evidence from the expected topic (96%).
- Acceptance target: at least 80% (passed).

Machine-readable details are in
`knowledge_base/vscode/evaluation/phase-6-results.json`.

## Phase 7: core assistance modes

The API exposes four schema-validated, read-only modes:

- `POST /api/v1/assist/error`
- `POST /api/v1/assist/feature`
- `POST /api/v1/assist/code`
- `POST /api/v1/assist/algorithm`

Every response is evidence-grounded when reliable, has an explicit safe fallback,
and sets `requires_user_approval` to `true`. Suggestions never edit files, execute
commands, install extensions, or change settings. Code and algorithm responses
include assumptions, tradeoffs, and verification steps where applicable.

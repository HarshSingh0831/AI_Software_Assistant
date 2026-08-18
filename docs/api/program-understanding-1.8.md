# Program-understanding API 1.8

`POST /api/v1/understanding/analyze` performs bounded active-file analysis. It returns native syntax nodes, symbols, static values, assignment history, relationships, documentation, evidence, conflicts, recommendations and complexity.

`POST /api/v1/workspace-index/files` incrementally persists an eligible redacted file. `POST /files/delete` and `/files/rename` invalidate or relocate all associated graph rows. `GET /api/v1/workspace-index/{workspace_id}` returns valid files, symbols, resolved relationships and evidence.

`POST /api/v1/documentation/official` requires `external_retrieval_permitted: true` and selects a URL only from Aether's official-source allowlist. The response preserves title, final URL, detected version, passage, retrieval timestamp and content hash.

`POST /api/v1/schemas/database-metadata` requires `approved: true`. It accepts schema metadata only. Aether discards any `records` member and never opens a database connection.

Ollama requests accept normalized evidence. Findings contain `claim`, `evidence_ids`, `kind`, `confidence` and `producer`. Unknown IDs are removed. Findings without support become assumptions and their confidence is capped.

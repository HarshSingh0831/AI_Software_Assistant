# Phase 8-10 API guide

All endpoints use schema version `0.1.0`, JSON bodies, and optional
`X-Correlation-ID` request headers. The API echoes the correlation ID.

## Tutorials

- `POST /api/v1/tutorials/generate` accepts `topic`, `skill_level`, and an optional
  `recommendation_id`. Supported polished topics are command palette, debugging,
  Git, terminal, and keyboard shortcuts.
- `POST /api/v1/tutorials/progress` records the current step, completion, and quiz
  answer in local SQLite storage.

Tutorial responses contain the objective, rationale, instructions, try-it actions,
expected results, mini quiz, next recommendation, and optional voice text. Depth
changes for beginner, intermediate, and advanced learners.

## Dashboard and history

- `GET /api/v1/dashboard/summary?session_id=...`
- `GET /api/v1/recommendations?session_id=...&status=accepted`
- `POST /api/v1/recommendations/interaction`
- `DELETE /api/v1/user/data?session_id=...`

Metrics are derived only from explicit recommendation interactions and tutorial
progress. The summary explains its calculations. Deletion permanently clears the
specified anonymous local session history.

## Offline behavior

The default configuration is local/offline-first. The sentence-transformer model,
FAISS index, SQLite database, tutorial catalog, and dashboard all run locally.
The extension presents normalized timeout/offline messages and does not silently
fall back to cloud processing.

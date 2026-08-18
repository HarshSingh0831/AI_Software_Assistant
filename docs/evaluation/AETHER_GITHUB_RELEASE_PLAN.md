# Aether GitHub Release Plan

**Target Version:** Aether 1.10.0 (Closed Alpha)  
**Date:** 2026-08-19  

---

## 1. Migration Overview

The local Aether project (`C:\Users\Harsh\OneDrive\Desktop\VS CODE\Aether`) is the sole source of truth for Aether 1.10.0 / 1.11.0. The existing repository (`HarshSingh0831/AI_Software_Assistant`) will be synchronized to reflect the full pnpm monorepo structure.

---

## 2. Directory & Component Mapping

- Move `apps/vscode-extension` to `apps/vscode-extension`.
- Move `services/api-backend` & `services/knowledge-worker` to `services/`.
- Move `packages/shared-types` to `packages/shared-types`.
- Move `shared/schemas` to `shared/schemas`.
- Move full `docs/` hierarchy (architecture, security, evaluation).
- Move `tests/` monorepo integration test suites.
- Copy root monorepo manifests: `package.json`, `pnpm-workspace.yaml`, `pyproject.toml`, `.prettierrc.json`, `docker-compose.yml`.

---

## 3. Files to Remove (Legacy Prototype)

Remove the following un-monorepo files from the early prototype:
- Top-level `src/` directory (`create_embeddings.py`, `load_documents.py`, `search.py`, `vector_store.py`, `ai_modules/`, `backend/app.py`).
- Top-level `extension/` directory (replaced by `apps/vscode-extension/`).

---

## 4. Safety & Rollback Plan

- **Backup Branch**: Created `backup/pre-aether-1.10-migration-20260819` before modifying files.
- **Commit Strategy**: Use clear, logical commits (`docs: update architecture and QA evaluation reports`, `feat: sync Aether 1.10.0 monorepo structure`, `release: Aether 1.10.0 closed alpha`).
- **No Force Push**: All operations will use normal git pushes without `-f` or `--force`.

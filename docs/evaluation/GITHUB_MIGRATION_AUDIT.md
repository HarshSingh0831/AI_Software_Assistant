# GitHub Migration Audit

**Date:** 2026-08-19  
**Source Repository:** `HarshSingh0831/AI_Software_Assistant`  
**Target Architecture:** Aether 1.10.0 / 1.11.0 Monorepo  

---

## 1. Current GitHub Structure vs. Local Project Structure

### GitHub Repository (`HarshSingh0831/AI_Software_Assistant`)
- `extension/` (Single extension package without Aether lifecycle/dashboard)
- `src/` (Flattened backend modules: `ai_modules`, `backend/app.py`, `rag_engine`, `document_engine`, `templates/`)
- `knowledge_base/` & `vector_db/` (Static doc files and indexes)
- `tests/test_all_modules.py`
- `README.md` (Version 1.0.0 prototype description)

### Local Monorepo (`Aether`)
- `apps/vscode-extension/` (Complete TypeScript extension with Detection, Chat, Dashboard, StartupCoordinator, SourceAccessPolicy)
- `services/api-backend/` (FastAPI monolith with endpoints for assistance, classification, context, dashboard, documentation, health, knowledge, marketplace, ollama, sessions, tutorials, understanding, workspace_index)
- `services/knowledge-worker/` (Allowlisted ingestion pipeline)
- `packages/shared-types/` (TypeScript API contracts)
- `shared/schemas/` (JSON Schemas version 0.1.0)
- `docs/` (Comprehensive architecture, QA evaluation, security baselines)
- `tests/` (Integration and performance regression suites)

---

## 2. File Comparison & Audit Breakdown

1. **GitHub-Only Files (Obsolete prototype files)**:
   - `src/create_embeddings.py`, `src/load_documents.py`, `src/search.py`, `src/vector_store.py` (Replaced by `services/api-backend/app/api/v1/` and `services/knowledge-worker/`).
   - `extension/src/sidebarProvider.ts` (Replaced by `apps/vscode-extension/src/providers/sidebarProvider.ts` and `aetherDashboard.ts`).

2. **Local-Only Files (Aether 1.10.0 / 1.11.0 Features)**:
   - All `apps/vscode-extension/src/lifecycle/` (`aetherLifecycleManager.ts`, `backendManager.ts`, `startupCoordinator.ts`, `extensionServices.ts`).
   - All `apps/vscode-extension/src/security/` (`sourceAccessPolicy.ts`, `privacyFilter.ts`, `transmissionPolicy.ts`).
   - All `services/api-backend/app/api/v1/` routers and AST/complexity understanding services (`app/services/complexity_analyzer.py`, `app/services/understanding.py`).

3. **Outdated Files & Information**:
   - `README.md`: Describes legacy prototype without Aether Detection, Chat dashboard, or Ollama model setup.
   - `extension/package.json`: Legacy extension manifest lacking Aether lifecycle settings and command contributions.

---

## 3. Migration Strategy

1. **Preserve History**: Retain commit history without force-pushing.
2. **Synchronize Monorepo**: Move all monorepo directories (`apps/`, `services/`, `packages/`, `shared/`, `docs/`, `tests/`, `package.json`, `pnpm-workspace.yaml`, `pyproject.toml`) into the root of `AI_Software_Assistant`.
3. **Remove Obsolete Root Files**: Cleanly remove top-level `src/`, legacy `extension/`, and prototype script entries.
4. **Update Documentation & Versioning**: Ensure `README.md`, `CHANGELOG.md`, and metadata reflect Aether 1.10.0 (Closed Alpha).

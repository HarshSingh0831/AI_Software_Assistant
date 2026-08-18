# Aether MVP developer guide

The repository is a pnpm/Python monorepo containing a VS Code extension, FastAPI
modular monolith, knowledge worker, shared contracts, and a local VS Code RAG corpus.

## Setup and checks

Run `.\scripts\bootstrap.ps1`, then:

```powershell
.\scripts\check-python.ps1
pnpm check
.\scripts\run-pnpm.ps1 -Workspace check
```

The API entry point is `services/api-backend/app/main.py`. Runtime learning data is
stored in the ignored `services/api-backend/app/data/aether.db`. The FAISS index is
built with `services/api-backend/scripts/build_rag_index.py`.

All API models inherit the strict versioned `AetherSchema`. Extension requests add a
correlation ID. Additive contract changes must update Pydantic models, shared
TypeScript interfaces, API tests, and extension guards together.

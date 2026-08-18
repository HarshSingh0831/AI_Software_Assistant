# ADR-0001: Use a contract-first monorepo

Status: Accepted  
Date: 2026-07-30

## Decision

Use one repository with:

- `apps/vscode-extension` for the first software adapter;
- `services/api-backend` for a modular FastAPI monolith;
- `services/knowledge-worker` for ingestion and evolution work;
- `packages/shared-types` and `shared/schemas` for versioned contracts.

The extension and backend communicate over explicitly versioned HTTP
interfaces. Software-specific logic remains in the adapter.

## Consequences

The MVP stays simple to run and version while preserving service boundaries.
Contract duplication across Python and TypeScript requires contract tests and
deliberate schema-version changes.

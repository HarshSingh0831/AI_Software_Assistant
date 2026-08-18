# Aether Current Architecture Audit

**Date:** 2026-08-19  
**Version Audited:** Aether 1.10.0 / 1.11.0  
**Status:** READY FOR CLOSED ALPHA  

---

## 1. Executive Summary

Aether is a local-first AI programming teacher and coding assistant integrated into Visual Studio Code. Unlike standard code-generation copilots that automatically produce code edits, Aether focuses on real-time explanations, algorithmic complexity detection, line-by-line teaching, and permission-gated interactive assistance.

This audit documents the local source of truth architecture across the VS Code extension, Python FastAPI backend, AST/parsing modules, caching, cancellation, privacy model, and test infrastructure.

---

## 2. Monorepo Architecture

The project is structured as a `pnpm` monorepo:

```text
AI_Software_Assistant / Aether Monorepo
├── apps/
│   └── vscode-extension/          # TypeScript VS Code extension (UI, lifecycle, Webview dashboard)
├── services/
│   ├── api-backend/               # Python FastAPI backend (assistance, complexity, Ollama integration)
│   └── knowledge-worker/          # Multi-format documentation ingest pipeline
├── packages/
│   └── shared-types/              # Shared TypeScript interfaces & API contracts
├── shared/
│   └── schemas/                   # JSON schemas (schema version 0.1.0)
├── docs/
│   ├── architecture/              # Architectural specs
│   ├── evaluation/                # QA benchmarks and migration audits
│   └── security/                  # Privacy baselines
└── tests/                         # End-to-end and integration suites
```

---

## 3. Core Subsystems & Data Flow

### A. Lifecycle Management & Startup
- **`AetherLifecycleManager`**: Manages state transitions (`OFF`, `STARTING`, `READY`, `STOPPING`, `ERROR`).
- **`StartupCoordinator`**: Controls window-level startup behavior (`ask`, `alwaysStart`, `neverStart`).
- **`BackendManager`**: Handles local backend health/version verification, bounded startup polling, and owned-process launch and shutdown on `127.0.0.1:8765`.

### B. Security & Privacy Model
- **`SourceAccessPolicy`**: Enforces strict permission gating before reading active documents or workspace files.
- **Consent Boundaries**: `workspace_parsing`, `runtime_inspection`, `tracing`, `test_execution`, `external_documentation`, `diagnostics`, `selected_code`, `command_usage`, `learning_analytics`, and `cloud_processing`. Monitoring defaults to `OFF`.
- **Redaction & Denylists**: Excludes `.env`, credentials, tokens, and secret patterns prior to processing.

### C. Real-Time Aether Detection & Parsing Pipeline
- **Debounced Continuous Analysis**: Triggers when typing pauses (250 ms debounce).
- **Multi-Language AST Analysis**: Uses Python AST facts and Tree-sitter grammars (Python, JS, TS, Java, C, C++).
- **Complexity Engine**: Evaluates time and auxiliary space complexity ($O(1)$, $O(\log N)$, $O(N)$, $O(N \log N)$, $O(N^2)$, $O(2^N)$), recursion, binary search, loop nesting, and collection growth. Flags external/unresolvable calls as `UNKNOWN`.

### D. Aether Chat & Model Pipeline
- **Unified Dashboard**: Hosts Detection and Chat tabs within a single VS Code Webview panel.
- **Request Correlation**: Correlates every user prompt with a request ID to prevent stale or out-of-order responses.
- **Local Model Routing**: Routes chat requests to local Ollama (`qwen2.5-coder:3b` with fallback to `qwen2.5:1.5b`).
- **Caching & Cancellation**: Implements bounded LRU caching for document hashes and cancels in-flight LLM requests when user typing resumes.

---

## 4. Verification & QA Baseline

- **Extension Unit Suite**: 76 passed, 4 skipped integration tests.
- **Backend Complexity Regression**: 10,000-line test passed in 1.31s.
- **Overall QA Score**: 84/100 (Ready for Closed Alpha).

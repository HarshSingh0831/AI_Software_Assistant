# CHANGELOG

All notable changes to Aether are documented in this file.

## [1.11.0] - 2026-08-19 (Current Release)

### Added
- **Startup Preference & Coordinator**: Added the `ask` / `alwaysStart` / `neverStart` startup configuration and once-per-window native prompt.
- **Centralized Lifecycle Management**: Added `AetherLifecycleManager` to orchestrate `OFF`, `STARTING`, `READY`, `STOPPING`, and `ERROR` state transitions cleanly across extension components.
- **Backend Lifecycle Controls**: Added `BackendManager` with compatible backend reuse, exact backend version validation (`1.11.0`), owned-process shutdown, bounded health polling, and unknown-port protection.
- **Dormant-by-Default Policy**: Kept analyzers, workspace review, runtime inspection, and source access dormant until both Aether lifecycle state is `READY` and consent policy permits them.

---

## [1.10.0] - 2026-08-08 (Completed Milestone)

### Added
- **Centralized Source Access Authorization**: Added `SourceAccessPolicy` ensuring strict separation between `selected_code` permissions and full workspace file parsing.
- **Unknown-Aware Complexity Analysis**: Enhanced Python AST analyzer to handle nested loops, recursion, binary search, growing collections, and explicitly report `UNKNOWN` when external function logic is unresolvable.
- **Unified Aether Dashboard**: Integrated Detection and Chat into a single persistent Webview dashboard with minimizable compact launcher state.
- **Request-Correlated Chat**: Added application-owned request state to prevent out-of-order responses and stale updates.
- **Bounded Caching & Cancellation**: Added LRU document-content hashing and automatic cancellation of pending AI requests upon editor typing.

---

## [1.9.0] - 2026-08-08

### Added
- Merged Detection and Chat into one unified VS Code dashboard with persistent tabs.
- Added cursor-aware real-time teaching for current line, surrounding block, and explained complexity.

---

## [1.8.0] - 2026-08-04

### Added
- Native Tree-sitter grammars for Python, JavaScript, TypeScript, Java, C, and C++.
- Persistent incremental workspace symbol evidence graph.

---

## [1.0.0] - 2026-07-30

### Added
- Initial release of permission-based context capture, grounded VS Code RAG, and FastAPI backend setup.

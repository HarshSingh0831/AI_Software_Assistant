# CHANGELOG

All notable changes to Aether are documented in this file.

## [1.10.0] - 2026-08-19 (Closed Alpha)

### Added
- **Centralized Source Access Authorization**: Added `SourceAccessPolicy` ensuring strict separation between `selected_code` permissions and full workspace file parsing.
- **Unknown-Aware Complexity Analysis**: Enhanced Python AST analyzer to handle nested loops, recursion, binary search, growing collections, and explicitly report `UNKNOWN` when external function logic is unresolvable.
- **Unified Aether Dashboard**: Integrated Detection and Chat into a single persistent Webview dashboard with minimizable compact launcher state.
- **Request-Correlated Chat**: Added application-owned request state to prevent out-of-order responses and stale updates.
- **Bounded Caching & Cancellation**: Added LRU document-content hashing and automatic cancellation of pending AI requests upon editor typing.

### Fixed & Remediated
- Resolved lifecycle startup race conditions with centralized `AetherLifecycleManager` state machine (`OFF`, `STARTING`, `READY`, `STOPPING`, `ERROR`).
- Added strict exact backend version validation (`1.11.0` / `1.10.0` compatibility checks).
- Expanded complexity regression test coverage to 10,000 lines (executing in < 1.5 seconds).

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

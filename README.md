# Aether

**Tagline:** Local-First AI Programming Teacher and Coding Assistant for VS Code

[![Release Status](https://img.shields.io/badge/status-Closed_Alpha-blue)](CHANGELOG.md)
[![Version](https://img.shields.io/badge/version-1.11.0-green)](package.json)
[![QA Score](https://img.shields.io/badge/QA_Score-84%2F100-brightgreen)](docs/evaluation/AETHER_FINAL_QA_STATUS.md)

---

## 🌟 What is Aether?

Aether is an intelligent, permission-gated programming teacher inside Visual Studio Code. Rather than acting as a standard code-generation copilot that silently writes or overwrites code, Aether actively teaches developers while they write code. It combines real-time line explanations, block summaries, algorithmic time and space complexity detection ($O(1) \to O(2^N)$), and local model integration with zero-latency response pipelines.

---

## 📌 Release Timeline & Versioning

- **1.10.0 (Completed Milestone)**: Added `SourceAccessPolicy`, unknown-aware structured complexity analysis, block teaching ranges, request-correlated Chat state, and bounded document/model LRU caches.
- **1.11.0 (Current Release)**: Added window-level **Startup Preference** (`ask` / `alwaysStart` / `neverStart` prompt), centralized `AetherLifecycleManager` state machine (`OFF`, `STARTING`, `READY`, `STOPPING`, `ERROR`), compatible backend reuse, exact backend version validation, owned-process shutdown, and bounded health polling.

---

## 💡 Why Aether?

Standard AI coding assistants rely on continuous autocomplete or automated file modifications. Aether takes an interactive **teaching-first** approach:

1. **Permission-Based & Local-First**: Source code context is never parsed or sent anywhere without explicit user authorization (`SourceAccessPolicy`).
2. **Deterministic & AST-Driven**: Computes time and space complexity bottlenecks using AST facts and grammars before invoking local AI models.
3. **Line-by-Line & Block Teaching**: Breaks down code structures progressively (Line $\rightarrow$ Block $\rightarrow$ Program Summary).
4. **Window Lifecycle Orchestration**: Manages local FastAPI backend startup and shutdown on `127.0.0.1:8765` cleanly per VS Code window.

---

## 🚀 Core Features

- **Window Lifecycle & Startup Coordinator**: Custom startup mode (`ask`, `alwaysStart`, `neverStart`) with explicit health/version handshakes.
- **Aether Detection**: Real-time cursor-aware teaching pane explaining current line intent, surrounding block structure, and full-file summary.
- **Aether Chat**: Request-correlated interactive chat dashboard routing to local Ollama (`qwen2.5-coder:3b`).
- **Complexity Analyzer**: AST analysis of time & space complexity, detecting recursion, binary search, sorting, and loop nesting. Unknown external calls are safely flagged as `UNKNOWN`.
- **Multi-Language Support**: AST and Tree-sitter parsing for Python, JavaScript, TypeScript, Java, C, and C++.
- **Privacy & Consent Boundaries**: Granular permissions (`workspace_parsing`, `selected_code`, `diagnostics`) defaulting to `OFF`.
- **Unified Webview Dashboard**: Single VS Code panel with tabbed Detection and Chat, minimizable without losing context state.

---

## 📖 Teaching Example

### 1. Simple Variable Assignment
```python
A = 10
```
- **Aether Explanation**: Assigns integer value `10` to variable `A`. Memory complexity is $O(1)$.

### 2. Print Statement
```python
print("Harsh")
```
- **Aether Explanation**: Standard output statement printing string literal `"Harsh"` to console. Execution time is $O(1)$.

### 3. Function & Loop Structure
```python
def calculate_total(items):
    total = 0
    for item in items:
        total += item.price
    return total
```
- **Line Explanation**: Iterates through each `item` in sequence `items` to accumulate `price`.
- **Block Explanation**: Linear traversal computing total sum over collection `items`.
- **Time Complexity**: $O(N)$ where $N$ is the number of elements in `items`.
- **Space Complexity**: $O(1)$ auxiliary space.

---

## 📊 Supported Languages

| Language | Line Explanation | Block/Function Explanation | AST Complexity Analysis | Grammars / Parsers |
| :--- | :---: | :---: | :---: | :---: |
| **Python** | ✅ | ✅ | ✅ (Native AST) | Python AST + Tree-sitter |
| **JavaScript** | ✅ | ✅ | ✅ | Tree-sitter JS |
| **TypeScript** | ✅ | ✅ | ✅ | Tree-sitter TS |
| **Java** | ✅ | ✅ | ✅ | Tree-sitter Java |
| **C** | ✅ | ✅ | ✅ | Tree-sitter C |
| **C++** | ✅ | ✅ | ✅ | Tree-sitter C++ |

---

## 🏗 Architecture & Data Flow

```mermaid
graph TD
    Developer([Developer Types in VS Code]) -->|250ms Debounce| Ext[VS Code Extension]
    Ext -->|Lifecycle Management| Manager[AetherLifecycleManager]
    Manager -->|Check Permissions| Policy{SourceAccessPolicy}
    Policy -->|Permitted| Detection[Aether Detection Pipeline]
    Policy -->|Denied| Off[Keep Dormant]
    
    Detection --> AST[Parser / AST Engine]
    AST --> Complexity[Complexity Analyzer]
    Complexity --> Teacher[Teaching Engine]
    Teacher --> Dashboard[Unified Webview Dashboard]
    
    Dashboard -->|Aether Chat Prompt| Chat[Aether Chat Engine]
    Chat -->|Correlated Request| Backend[FastAPI Backend 1.11.0]
    Backend -->|Local Inference| Ollama[Local Ollama Service]
    Ollama -->|Qwen 2.5 Coder 3B| Backend
    Backend --> Dashboard
```

---

## ⚙ Setup & Installation

### Prerequisites
- **Node.js**: 20 LTS or newer
- **pnpm**: 11.9 or newer
- **Python**: 3.11 or newer
- **VS Code**: 1.95 or newer

### 1. Monorepo Setup
```powershell
# Install pnpm workspace dependencies
pnpm install

# Setup backend Python virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e services/api-backend
```

### 2. Run Local Backend
```powershell
python -m uvicorn app.main:app --host 127.0.0.1 --port 8765
```

### 3. Ollama Local Model Setup
```powershell
# Install Ollama and pull supported coding model
ollama pull qwen2.5-coder:3b
```

---

## 🧪 Testing & Verification Results

```powershell
# Run Extension & Monorepo TypeScript tests
pnpm check

# Run Backend Python complexity and health tests
python -m pytest services/api-backend/tests
```

- **Extension Unit Suite**: 76 passed, 4 skipped (80 total)
- **10,000-Line Complexity Regression**: Passed in 1.31s ($O(1)$ verification under 6s budget)
- **5,000-Line Complexity Regression**: Passed (under 3s budget)

---

## 📌 Current Status & Roadmap

- **Current Version**: `1.11.0` (Closed Alpha)
- **QA Score**: 84/100 ([docs/evaluation/AETHER_FINAL_QA_STATUS.md](docs/evaluation/AETHER_FINAL_QA_STATUS.md))
- **Status**: **READY FOR CLOSED ALPHA** (Not production-ready)

### Roadmap to Beta
- [ ] Add webview visual automated DOM testing harness.
- [ ] Expand non-Python AST static complexity depth.
- [ ] Bundle local backend binary runtime inside VSIX packaging pipeline.

---

## 📄 License

See [LICENSE](LICENSE) file for license rights.

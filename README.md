# 🤖 AI-Based Software Learning Assistant & Code Complexity Optimizer

An intelligent, context-aware AI learning companion integrated into **Visual Studio Code**. The assistant combines **Retrieval-Augmented Generation (RAG)** for accurate documentation search with a **Real-Time Code Complexity Optimizer** ($O(N^2) \rightarrow O(N)$) and **High-Graphic Animated Tutorials** rendered inside VS Code Webview panels.

---

## 🌟 Key Features

1. **RAG Semantic Search & Q&A (`/ask`, `/search`)**:
   - Queries a FAISS Vector Database (`all-MiniLM-L6-v2`) containing official VS Code documentation and research PDFs with zero hallucinations.

2. **Real-Time Code Complexity Optimizer (`/analyze-complexity`)**:
   - Analyzes active code snippets for time/space complexity bottlenecks ($O(N^2)$ nested loops, $O(2^N)$ un-memoized recursion, $O(N^2 \log N)$ sort-in-loop).
   - Recommends $O(N)$ Hash Map lookups, Dynamic Programming `@lru_cache`, and algorithmic refactoring with side-by-side complexity comparisons.

3. **High-Graphic Animated Tutorials (`/animated-tutorial`, `/tutorial-view`)**:
   - Generates step-by-step interactive **HTML5 Canvas Animations** inside VS Code Webviews.
   - Features animated element pointers, real-time Hash-Map state updates, active code highlighting, and playback controls (Play/Pause, Step Prev/Next).

4. **Proactive Recommendation Engine (`/recommend`)**:
   - Monitors active editor context (file type, user actions) to suggest keyboard shortcuts, extensions, and workflow tips.

---

## 📁 Modular Project Structure (Chapter 14 Standard)

```text
AI_Software_Assistant/
├── knowledge_base/
│   ├── vscode/                   # JSON documentation files
│   └── pdfs/                     # PDF research papers
├── vector_db/
│   ├── vscode.index              # FAISS vector index
│   └── documents.pkl             # Document mapping metadata
├── src/
│   ├── config/
│   │   └── settings.py           # Centralized configuration & directory paths
│   ├── document_engine/
│   │   └── loader.py             # Multi-format document ingest (JSON & PDF)
│   ├── rag_engine/
│   │   ├── vector_store.py       # FAISS index builder & storage manager
│   │   └── retriever.py          # Semantic similarity search retriever
│   ├── ai_modules/
│   │   ├── complexity_analyzer.py# Real-time O(N^2) vs O(N) code optimizer
│   │   ├── animated_tutorial_engine.py # High-graphic visual tutorial generator
│   │   └── recommendation_engine.py   # Proactive recommendation generator
│   ├── templates/
│   │   └── tutorial_webview.html # Canvas/SVG Animated Tutorial Webview
│   └── backend/
│       └── app.py                # FastAPI REST Application
├── extension/
│   ├── package.json              # VS Code Extension manifest
│   └── src/
│       ├── extension.ts          # Extension entry point & command handlers
│       └── sidebarProvider.ts    # Sidebar Webview provider
├── tests/
│   └── test_all_modules.py       # Verification test suite
├── run_assistant.py              # Application launcher script
└── requirements.txt              # Project dependencies
```

---

## 🚀 Quickstart Guide

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 2. Run Backend Server
```bash
python run_assistant.py
```
- **Backend API**: `http://127.0.0.1:8000`
- **OpenAPI Docs**: `http://127.0.0.1:8000/docs`
- **Animated Tutorial View**: `http://127.0.0.1:8000/tutorial-view`

### 3. Run Test Suite
```bash
python tests/test_all_modules.py
```

---

## 📡 REST API Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `GET /health` | `GET` | Service status and vector store health |
| `POST /search` | `POST` | Vector similarity search returning top matching document objects |
| `POST /ask` | `POST` | RAG-grounded answer retrieval endpoint |
| `POST /analyze-complexity` | `POST` | Real-time code complexity analysis & $O(N)$ refactoring |
| `POST /animated-tutorial` | `POST` | Generates graphic tutorial keyframe payload |
| `GET /tutorial-view` | `GET` | Serves HTML5 Canvas Animated Webview player |
| `POST /recommend` | `POST` | Proactive recommendation generator |

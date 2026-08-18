import os
from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from typing import Optional, Dict, Any, List

from src.config.settings import HOST, PORT, BASE_DIR
from src.rag_engine.retriever import RAGRetriever
from src.ai_modules.complexity_analyzer import CodeComplexityAnalyzer
from src.ai_modules.animated_tutorial_engine import AnimatedTutorialEngine
from src.ai_modules.recommendation_engine import RecommendationEngine

app = FastAPI(
    title="AI-Based Software Learning Assistant API",
    description="FastAPI Backend for VS Code Extension featuring RAG Search, Code Complexity Optimization, High-Graphic Animated Tutorials, and Recommendations.",
    version="1.0.0"
)

# Initialize Core Services
retriever = RAGRetriever()
complexity_analyzer = CodeComplexityAnalyzer()
tutorial_engine = AnimatedTutorialEngine()
recommendation_engine = RecommendationEngine()


# Request Schemas
class SearchQuery(BaseModel):
    query: str
    top_k: Optional[int] = 1

class CodeAnalysisRequest(BaseModel):
    code: str
    language: Optional[str] = "python"

class TutorialRequest(BaseModel):
    topic: str
    user_level: Optional[str] = "intermediate"

class ContextRequest(BaseModel):
    file_type: Optional[str] = ""
    recent_action: Optional[str] = ""


# Endpoints
@app.get("/health")
def health_check():
    return {
        "status": "online",
        "service": "AI Software Learning Assistant Backend",
        "vector_store_active": retriever.store_manager.index is not None
    }


@app.post("/search")
def search_documents(request: SearchQuery):
    """Semantic search against FAISS knowledge base (JSON + PDF)."""
    results = retriever.search(request.query, top_k=request.top_k)
    return {
        "query": request.query,
        "count": len(results),
        "results": results
    }


@app.post("/ask")
def ask_question(request: SearchQuery):
    """RAG-grounded answer retrieval endpoint."""
    results = retriever.search(request.query, top_k=request.top_k)
    if not results:
        return {
            "query": request.query,
            "answer": "No relevant documentation found in the knowledge base.",
            "sources": []
        }

    top_doc = results[0]
    return {
        "query": request.query,
        "answer": top_doc["text"],
        "sources": [top_doc["title"]]
    }


@app.post("/analyze-complexity")
def analyze_code_complexity(request: CodeAnalysisRequest):
    """Real-time O(N^2) vs O(N) code time/space complexity analysis."""
    result = complexity_analyzer.analyze_code(request.code, request.language)
    return result


@app.post("/animated-tutorial")
def get_animated_tutorial(request: TutorialRequest):
    """Generates high-graphic step-by-step interactive tutorial keyframes."""
    payload = tutorial_engine.generate_tutorial(request.topic, request.user_level)
    return payload


@app.get("/tutorial-view", response_class=HTMLResponse)
def serve_tutorial_webview():
    """Serves the High-Graphic Animated Canvas Webview Interface for VS Code."""
    template_path = os.path.join(BASE_DIR, "src", "templates", "tutorial_webview.html")
    if os.path.exists(template_path):
        with open(template_path, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    raise HTTPException(status_code=404, detail="Tutorial template not found")


@app.post("/recommend")
def get_recommendations(request: ContextRequest):
    """Proactive recommendation generator."""
    recs = recommendation_engine.generate_recommendations({
        "file_type": request.file_type,
        "recent_action": request.recent_action
    })
    return {"recommendations": recs}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=HOST, port=PORT)

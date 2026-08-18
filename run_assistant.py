import sys
import os
import uvicorn

# Ensure root directory is on sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from src.config.settings import HOST, PORT
from src.rag_engine.vector_store import VectorStoreManager


def main():
    print("=" * 65)
    print(" 🚀 Starting AI-Based Software Learning Assistant Backend Server")
    print("=" * 65)

    # Step 1: Check and load/build FAISS Vector Store
    print("\n[Step 1] Initializing Vector Store & Knowledge Base...")
    manager = VectorStoreManager()
    manager.load_store()

    # Step 2: Print Service Info
    print("\n[Step 2] Launching FastAPI REST Server...")
    print(f" -> Service Host: http://{HOST}:{PORT}")
    print(f" -> Interactive OpenAPI Docs: http://{HOST}:{PORT}/docs")
    print(f" -> High-Graphic Animated Tutorial Webview: http://{HOST}:{PORT}/tutorial-view")
    print("\nPress Ctrl+C to stop the server.\n")

    # Step 3: Start Uvicorn Server
    uvicorn.run("src.backend.app:app", host=HOST, port=PORT, reload=True)


if __name__ == "__main__":
    main()

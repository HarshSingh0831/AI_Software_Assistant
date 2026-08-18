import os

# ============================================================
# Project Configuration & Directory Paths
# ============================================================

# Base project directory
BASE_DIR = os.path.dirname(
    os.path.dirname(
        os.path.dirname(
            os.path.abspath(__file__)
        )
    )
)

# Knowledge base paths
KNOWLEDGE_BASE_DIR = os.path.join(BASE_DIR, "knowledge_base")
VSCODE_KNOWLEDGE_DIR = os.path.join(KNOWLEDGE_BASE_DIR, "vscode")
PDF_KNOWLEDGE_DIR = os.path.join(KNOWLEDGE_BASE_DIR, "pdfs")

# Vector DB storage paths
VECTOR_DB_DIR = os.path.join(BASE_DIR, "vector_db")
INDEX_PATH = os.path.join(VECTOR_DB_DIR, "vscode.index")
DOCUMENTS_PATH = os.path.join(VECTOR_DB_DIR, "documents.pkl")

# Embedding Model Configuration
EMBEDDING_MODEL_NAME = "all-MiniLM-L6-v2"

# Backend API Configuration
HOST = "127.0.0.1"
PORT = 8000

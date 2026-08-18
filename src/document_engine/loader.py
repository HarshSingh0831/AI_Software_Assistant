import os
import json
from typing import List, Dict, Any

try:
    from pypdf import PdfReader
    HAS_PYPDF = True
except ImportError:
    HAS_PYPDF = False

from src.config.settings import VSCODE_KNOWLEDGE_DIR, PDF_KNOWLEDGE_DIR


def load_vscode_json_docs() -> List[Dict[str, Any]]:
    """
    Loads JSON documents from the knowledge_base/vscode folder.
    Returns structured document objects.
    """
    documents = []

    if not os.path.exists(VSCODE_KNOWLEDGE_DIR):
        return documents

    for file in os.listdir(VSCODE_KNOWLEDGE_DIR):
        if file.endswith(".json"):
            file_path = os.path.join(VSCODE_KNOWLEDGE_DIR, file)
            with open(file_path, "r", encoding="utf-8") as f:
                data = json.load(f)

                formatted_text = f"""
Feature Name: {data.get('feature_name', '')}
Category: {data.get('category', '')}
Description: {data.get('description', '')}
Purpose: {data.get('purpose', '')}
How To Use: {data.get('how_to_use', '')}
Related Features: {data.get('related_features', '')}
Keywords: {data.get('keywords', '')}
"""
                documents.append({
                    "id": file,
                    "type": "json",
                    "title": data.get('feature_name', file),
                    "text": formatted_text.strip(),
                    "source": file_path
                })

    return documents


def load_pdf_docs(pdf_dir: str = PDF_KNOWLEDGE_DIR, chunk_size: int = 1000) -> List[Dict[str, Any]]:
    """
    Extracts text from PDF files in the specified directory and splits them into chunks.
    """
    documents = []

    if not HAS_PYPDF or not os.path.exists(pdf_dir):
        return documents

    for file in os.listdir(pdf_dir):
        if file.endswith(".pdf"):
            file_path = os.path.join(pdf_dir, file)
            try:
                reader = PdfReader(file_path)
                full_text = ""
                for page_num, page in enumerate(reader.pages):
                    page_text = page.extract_text() or ""
                    full_text += f"\n--- Page {page_num + 1} ---\n" + page_text

                # Simple semantic chunking
                words = full_text.split()
                for i in range(0, len(words), chunk_size):
                    chunk_text = " ".join(words[i:i + chunk_size])
                    documents.append({
                        "id": f"{file}_chunk_{i // chunk_size}",
                        "type": "pdf",
                        "title": f"{file} (Part {(i // chunk_size) + 1})",
                        "text": chunk_text,
                        "source": file_path
                    })
            except Exception as e:
                print(f"[Warning] Failed to read PDF {file}: {e}")

    return documents


def load_all_documents() -> List[Dict[str, Any]]:
    """
    Loads all JSON and PDF knowledge base documents.
    """
    json_docs = load_vscode_json_docs()
    pdf_docs = load_pdf_docs()
    return json_docs + pdf_docs


if __name__ == "__main__":
    docs = load_all_documents()
    print(f"Total Documents Ingested: {len(docs)}")
    if docs:
        print("\nSample Document:\n", docs[0]["text"][:300])

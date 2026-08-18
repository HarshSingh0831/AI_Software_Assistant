import os
import pickle
import faiss
from sentence_transformers import SentenceTransformer

from src.config.settings import (
    EMBEDDING_MODEL_NAME,
    VECTOR_DB_DIR,
    INDEX_PATH,
    DOCUMENTS_PATH
)
from src.document_engine.loader import load_all_documents


class VectorStoreManager:
    """
    Manages FAISS Vector Store creation, indexing, saving, and loading.
    """

    def __init__(self, model_name: str = EMBEDDING_MODEL_NAME):
        self.model_name = model_name
        self.model = SentenceTransformer(model_name)
        self.index = None
        self.documents = []

    def build_index(self):
        """Loads all documents, generates embeddings, and constructs the FAISS index."""
        print("[Info] Ingesting documents...")
        self.documents = load_all_documents()
        if not self.documents:
            print("[Warning] No documents found to index!")
            return

        texts = [doc["text"] for doc in self.documents]
        print(f"[Info] Generating embeddings for {len(texts)} documents using '{self.model_name}'...")
        embeddings = self.model.encode(texts)

        dimension = embeddings.shape[1]
        self.index = faiss.IndexFlatL2(dimension)
        self.index.add(embeddings)

        print(f"[Success] Indexed {self.index.ntotal} vector vectors.")
        self.save_store()

    def save_store(self):
        """Saves the FAISS index and documents metadata to disk."""
        os.makedirs(VECTOR_DB_DIR, exist_ok=True)
        if self.index is not None:
            faiss.write_index(self.index, INDEX_PATH)
            with open(DOCUMENTS_PATH, "wb") as f:
                pickle.dump(self.documents, f)
            print(f"[Success] Saved index to '{INDEX_PATH}' and documents to '{DOCUMENTS_PATH}'.")

    def load_store(self):
        """Loads the FAISS index and documents from disk."""
        if not os.path.exists(INDEX_PATH) or not os.path.exists(DOCUMENTS_PATH):
            print("[Info] Vector store files missing. Building new index...")
            self.build_index()
            return

        self.index = faiss.read_index(INDEX_PATH)
        with open(DOCUMENTS_PATH, "rb") as f:
            self.documents = pickle.load(f)
        print(f"[Success] Loaded FAISS vector store with {self.index.ntotal} vectors.")


if __name__ == "__main__":
    manager = VectorStoreManager()
    manager.build_index()

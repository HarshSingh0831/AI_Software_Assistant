from typing import List, Dict, Any
from sentence_transformers import SentenceTransformer

from src.config.settings import EMBEDDING_MODEL_NAME
from src.rag_engine.vector_store import VectorStoreManager


class RAGRetriever:
    """
    Retrieves Top-K relevant knowledge base documents using semantic similarity search.
    """

    def __init__(self):
        self.model = SentenceTransformer(EMBEDDING_MODEL_NAME)
        self.store_manager = VectorStoreManager()
        self.store_manager.load_store()

    def search(self, query: str, top_k: int = 1) -> List[Dict[str, Any]]:
        """
        Encodes query and retrieves Top-K matching documents with relevance scores.
        """
        if self.store_manager.index is None or self.store_manager.index.ntotal == 0:
            return []

        query_embedding = self.model.encode([query])
        distances, indices = self.store_manager.index.search(query_embedding, k=min(top_k, self.store_manager.index.ntotal))

        results = []
        for i, idx in enumerate(indices[0]):
            if idx < len(self.store_manager.documents):
                doc = self.store_manager.documents[idx].copy()
                doc["score"] = float(distances[0][i])
                results.append(doc)

        return results


if __name__ == "__main__":
    retriever = RAGRetriever()
    query = "How do I run terminal in VS Code?"
    matches = retriever.search(query, top_k=2)
    print(f"\nQuery: {query}\nMatches Found: {len(matches)}")
    for m in matches:
        print(f"\n--- Title: {m['title']} (Score: {m['score']:.4f}) ---")
        print(m["text"])

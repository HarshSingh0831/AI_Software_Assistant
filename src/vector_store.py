import faiss
import pickle
import os

from sentence_transformers import SentenceTransformer

from load_documents import load_vscode_docs


# Load documents

documents = load_vscode_docs()

print(
    "Documents Loaded:",
    len(documents)
)


# Load embedding model

model = SentenceTransformer(
    "all-MiniLM-L6-v2"
)


# Create embeddings

embeddings = model.encode(
    documents
)


# Get embedding dimension

dimension = embeddings.shape[1]


# Create FAISS database

index = faiss.IndexFlatL2(
    dimension
)


# Add embeddings

index.add(
    embeddings
)


print(
    "Vectors stored:",
    index.ntotal
)


# Create storage folder

os.makedirs(
    "vector_db",
    exist_ok=True
)


# Save FAISS index

faiss.write_index(
    index,
    "vector_db/vscode.index"
)


# Save documents mapping

with open(
    "vector_db/documents.pkl",
    "wb"
) as f:

    pickle.dump(
        documents,
        f
    )


print(
    "Vector Database Created Successfully"
)
from sentence_transformers import SentenceTransformer

from load_documents import load_vscode_docs


# Step 1: Load documents

documents = load_vscode_docs()


print(
    "Documents Loaded:",
    len(documents)
)


# Step 2: Load embedding model

model = SentenceTransformer(
    "all-MiniLM-L6-v2"
)


# Step 3: Convert text into vectors

embeddings = model.encode(
    documents
)


print(
    "Embedding Created"
)


print(
    "Shape:",
    embeddings.shape
)
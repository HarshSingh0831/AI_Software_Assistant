import os
import faiss
import pickle

from sentence_transformers import SentenceTransformer


# ==============================
# Find project root folder
# ==============================

BASE_DIR = os.path.dirname(
    os.path.dirname(
        os.path.abspath(__file__)
    )
)


# ==============================
# Load Embedding Model
# ==============================

model = SentenceTransformer(
    "all-MiniLM-L6-v2"
)


# ==============================
# Load FAISS Index
# ==============================

index_path = os.path.join(
    BASE_DIR,
    "vector_db",
    "vscode.index"
)


index = faiss.read_index(
    index_path
)


# ==============================
# Load Documents
# ==============================

docs_path = os.path.join(
    BASE_DIR,
    "vector_db",
    "documents.pkl"
)


with open(
    docs_path,
    "rb"
) as f:

    documents = pickle.load(f)



# ==============================
# Search Function
# ==============================

def search(query):

    query_embedding = model.encode(
        [query]
    )


    distance, result = index.search(
        query_embedding,
        k=1
    )


    return documents[
        result[0][0]
    ]



# ==============================
# Test
# ==============================

if __name__ == "__main__":

    question = input(
        "Ask VS Code AI: "
    )


    answer = search(
        question
    )


    print(
        "\nAI Found:\n"
    )


    print(answer)
from fastapi import APIRouter

from app.schemas.knowledge import KnowledgeSearchRequest, KnowledgeSearchResponse
from app.services.knowledge_retriever import get_retriever

router = APIRouter(prefix="/knowledge", tags=["knowledge"])


@router.post("/search", response_model=KnowledgeSearchResponse)
def search_knowledge(request: KnowledgeSearchRequest) -> KnowledgeSearchResponse:
    return get_retriever().search(
        request.query,
        topic=request.topic,
        product_version=request.product_version,
        top_k=request.top_k,
    )

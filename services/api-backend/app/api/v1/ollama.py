from fastapi import APIRouter, HTTPException

from app.schemas.ollama import OllamaChatRequest, OllamaChatResponse, OllamaStatusResponse
from app.services.ollama import ollama_chat, ollama_status

router = APIRouter(prefix="/ollama", tags=["ollama"])


@router.get("/status", response_model=OllamaStatusResponse)
async def status() -> OllamaStatusResponse:
    return await ollama_status()


@router.post("/chat", response_model=OllamaChatResponse)
async def chat(request: OllamaChatRequest) -> OllamaChatResponse:
    try:
        return await ollama_chat(request)
    except RuntimeError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error

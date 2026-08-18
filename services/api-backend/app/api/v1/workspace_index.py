from fastapi import APIRouter

from app.schemas.workspace_index import (
    DeleteFileRequest,
    IndexFileRequest,
    IndexFileResponse,
    RenameFileRequest,
    WorkspaceGraphResponse,
)
from app.services.workspace_index import delete_file, index_file, rename_file, workspace_graph

router = APIRouter(prefix="/workspace-index", tags=["workspace-index"])


@router.post("/files", response_model=IndexFileResponse)
async def put_file(request: IndexFileRequest) -> IndexFileResponse:
    return index_file(request)


@router.post("/files/delete")
async def remove_file(request: DeleteFileRequest) -> dict[str, bool]:
    return {"deleted": delete_file(request.workspace_id, request.file)}


@router.post("/files/rename")
async def move_file(request: RenameFileRequest) -> dict[str, bool]:
    return {"renamed": rename_file(request.workspace_id, request.file, request.new_file)}


@router.get("/{workspace_id}", response_model=WorkspaceGraphResponse)
async def graph(workspace_id: str) -> WorkspaceGraphResponse:
    return workspace_graph(workspace_id)

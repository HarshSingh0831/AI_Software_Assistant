from fastapi import APIRouter, Header

from app.schemas.session import (
    MockRecommendation,
    SessionCapabilities,
    SessionRequest,
    SessionResponse,
)
from app.services.database import connect

router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.post("", response_model=SessionResponse)
async def create_session(
    request: SessionRequest,
    idempotency_key: str = Header(min_length=8, max_length=100),
) -> SessionResponse:
    # Phase 2 sessions are anonymous and stateless. The stable session ID and
    # idempotency key make retries safe without collecting identity data.
    del idempotency_key
    with connect() as connection:
        connection.execute(
            """
            INSERT INTO user_profile(session_id, skill_level)
            VALUES (?, 'beginner')
            ON CONFLICT(session_id) DO NOTHING
            """,
            (request.session_id,),
        )
    return SessionResponse(
        session_id=request.session_id,
        capabilities=SessionCapabilities(
            commands=[
                "ask",
                "explain_error",
                "recommend_approach",
                "learn_feature",
            ]
        ),
        recommendations=[
            MockRecommendation(
                id="mock-command-palette",
                type="feature",
                title="Discover commands faster",
                summary="Use the Command Palette to find VS Code actions without navigating menus.",
                why="This is a safe Phase 2 preview; no editor activity was inspected.",
            ),
            MockRecommendation(
                id="mock-explain-error",
                type="error",
                title="Explain the current diagnostic",
                summary="Select Aether: Explain Current Error to preview the assistance workflow.",
                why="The command is user-triggered and monitoring remains disabled.",
            ),
        ],
    )

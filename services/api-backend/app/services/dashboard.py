from datetime import UTC, datetime

from app.schemas.analytics import AnalyticsSummary
from app.schemas.dashboard import (
    DashboardResponse,
    InteractionRequest,
    RecommendationHistoryItem,
)
from app.services.database import connect


def record_interaction(request: InteractionRequest) -> RecommendationHistoryItem:
    with connect() as connection:
        cursor = connection.execute(
            """
            INSERT INTO recommendations
                (session_id, recommendation_id, recommendation_type, title, summary,
                 status, topic, estimated_actions_saved)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                request.session_id,
                request.recommendation_id,
                request.recommendation_type,
                request.title,
                request.summary,
                request.action,
                request.topic,
                request.estimated_actions_saved,
            ),
        )
        row = connection.execute(
            "SELECT * FROM recommendations WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
    return _history_item(row)


def recommendation_history(
    session_id: str, status: str | None, recommendation_type: str | None
) -> list[RecommendationHistoryItem]:
    clauses = ["session_id = ?"]
    values: list[object] = [session_id]
    if status:
        clauses.append("status = ?")
        values.append(status)
    if recommendation_type:
        clauses.append("recommendation_type = ?")
        values.append(recommendation_type)
    with connect() as connection:
        rows = connection.execute(
            f"SELECT * FROM recommendations WHERE {' AND '.join(clauses)} "
            "ORDER BY created_at DESC, id DESC LIMIT 100",
            values,
        ).fetchall()
    return [_history_item(row) for row in rows]


def dashboard_summary(session_id: str) -> DashboardResponse:
    with connect() as connection:
        recommendation_rows = connection.execute(
            "SELECT status, topic, estimated_actions_saved FROM recommendations "
            "WHERE session_id = ?",
            (session_id,),
        ).fetchall()
        tutorial_rows = connection.execute(
            "SELECT tutorial_id, completed, quiz_score FROM tutorial_progress WHERE session_id = ?",
            (session_id,),
        ).fetchall()
        profile = connection.execute(
            "SELECT skill_level FROM user_profile WHERE session_id = ?", (session_id,)
        ).fetchone()
    counts = {
        status: sum(row["status"] == status for row in recommendation_rows)
        for status in ("accepted", "rejected", "dismissed")
    }
    scores = [float(row["quiz_score"]) for row in tutorial_rows if row["quiz_score"] is not None]
    learned = sorted(
        row["tutorial_id"].removeprefix("vscode-") for row in tutorial_rows if row["completed"]
    )
    topic_evidence: dict[str, list[int]] = {}
    for row in recommendation_rows:
        if row["topic"]:
            topic_evidence.setdefault(row["topic"], []).append(
                1 if row["status"] == "accepted" else 0
            )
    for row in tutorial_rows:
        topic = row["tutorial_id"].removeprefix("vscode-")
        if row["quiz_score"] is not None:
            topic_evidence.setdefault(topic, []).append(1 if row["quiz_score"] >= 0.7 else 0)
    proficiency = {topic: sum(values) / len(values) for topic, values in topic_evidence.items()}
    strong = sorted(topic for topic, score in proficiency.items() if score >= 0.7)
    weak = sorted(topic for topic, score in proficiency.items() if score < 0.5)
    completed = sum(bool(row["completed"]) for row in tutorial_rows)
    summary = AnalyticsSummary(
        skill_level=profile["skill_level"] if profile else "beginner",
        recommendations_accepted=counts["accepted"],
        recommendations_rejected=counts["rejected"],
        recommendations_dismissed=counts["dismissed"],
        tutorials_completed=completed,
        average_quiz_score=(sum(scores) / len(scores)) if scores else 0,
        estimated_actions_saved=sum(
            row["estimated_actions_saved"]
            for row in recommendation_rows
            if row["status"] == "accepted"
        ),
        features_learned=learned,
        weak_areas=weak,
        strong_areas=strong,
        weekly_summary=(
            f"You completed {completed} tutorial(s) and accepted "
            f"{counts['accepted']} recommendation(s)."
        ),
        metric_explanations={
            "estimated_actions_saved": (
                "Sum of conservative action estimates for accepted recommendations."
            ),
            "strong_areas": "Topics with at least 70% positive evidence.",
            "weak_areas": "Topics with below 50% positive evidence.",
            "quiz_score": "Correct answers divided by submitted tutorial quizzes.",
        },
    )
    return DashboardResponse(summary=summary, generated_at=datetime.now(UTC))


def delete_user_data(session_id: str) -> int:
    deleted = 0
    with connect() as connection:
        for table in (
            "recommendations",
            "tutorial_progress",
            "interaction_events",
            "user_profile",
        ):
            cursor = connection.execute(f"DELETE FROM {table} WHERE session_id = ?", (session_id,))
            deleted += cursor.rowcount
    return deleted


def _history_item(row: object) -> RecommendationHistoryItem:
    return RecommendationHistoryItem(
        id=row["id"],  # type: ignore[index]
        recommendation_id=row["recommendation_id"],  # type: ignore[index]
        recommendation_type=row["recommendation_type"],  # type: ignore[index]
        title=row["title"],  # type: ignore[index]
        summary=row["summary"],  # type: ignore[index]
        status=row["status"],  # type: ignore[index]
        topic=row["topic"],  # type: ignore[index]
        created_at=datetime.fromisoformat(row["created_at"]).replace(tzinfo=UTC),  # type: ignore[index]
    )

from pydantic import Field

from app.schemas.base import AetherSchema


class QuizOption(AetherSchema):
    id: str
    label: str = Field(max_length=300)


class TutorialQuiz(AetherSchema):
    question: str = Field(max_length=500)
    options: list[QuizOption] = Field(min_length=2, max_length=4)
    correct_option_id: str
    explanation: str = Field(max_length=1_000)


class TutorialSource(AetherSchema):
    title: str
    url: str


class TutorialStep(AetherSchema):
    order: int = Field(ge=1)
    title: str = Field(max_length=200)
    instruction: str = Field(max_length=4_000)
    expected_result: str = Field(max_length=2_000)
    try_it_action: str = Field(max_length=1_000)


class Tutorial(AetherSchema):
    id: str
    title: str = Field(max_length=200)
    learning_objective: str = Field(max_length=1_000)
    why_it_matters: str = Field(max_length=1_000)
    skill_level: str
    steps: list[TutorialStep] = Field(min_length=1)
    quiz: TutorialQuiz
    next_recommendation: str = Field(max_length=500)
    voice_text: str | None = Field(default=None, max_length=4_000)
    sources: list[TutorialSource] = Field(default_factory=list)


class TutorialGenerateRequest(AetherSchema):
    topic: str = Field(max_length=100)
    skill_level: str = Field(pattern="^(beginner|intermediate|advanced)$")
    recommendation_id: str | None = None


class TutorialProgressRequest(AetherSchema):
    session_id: str = Field(min_length=8, max_length=100)
    tutorial_id: str
    step: int = Field(ge=0)
    completed: bool = False
    quiz_option_id: str | None = None


class TutorialProgressResponse(AetherSchema):
    tutorial_id: str
    current_step: int
    completed: bool
    quiz_score: float | None = Field(default=None, ge=0, le=1)

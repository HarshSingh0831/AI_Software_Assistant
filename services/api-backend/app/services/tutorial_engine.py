from copy import deepcopy

from app.schemas.tutorial import (
    QuizOption,
    Tutorial,
    TutorialGenerateRequest,
    TutorialProgressRequest,
    TutorialProgressResponse,
    TutorialQuiz,
    TutorialSource,
    TutorialStep,
)
from app.services.database import connect
from app.services.vscode_docs import find_official_documentation

CATALOG = {
    "command-palette": ("Command Palette", "Find and run any VS Code command", "Ctrl+Shift+P"),
    "debugging": ("Debugging", "Pause code and inspect program state", "F5"),
    "git": ("Source Control", "Review, stage, and commit changes safely", "Ctrl+Shift+G"),
    "terminal": ("Integrated Terminal", "Run project tools without leaving VS Code", "Ctrl+`"),
    "shortcuts": (
        "Keyboard Shortcuts",
        "Discover and customize efficient keybindings",
        "Ctrl+K Ctrl+S",
    ),
}


def generate_tutorial(request: TutorialGenerateRequest) -> Tutorial:
    topic = request.topic.lower().replace(" ", "-")
    if topic not in CATALOG:
        raise ValueError("Topic is not in the local polished tutorial catalog")
    title, objective, shortcut = CATALOG[topic]
    depth = {
        "beginner": "We will explain each action and its visible result.",
        "intermediate": "We will focus on a repeatable workflow and validation.",
        "advanced": "We will focus on the fastest path, keyboard access, and edge cases.",
    }[request.skill_level]
    steps = [
        TutorialStep(
            order=1,
            title=f"Open {title}",
            instruction=f"Use {shortcut} to open the relevant VS Code surface. {depth}",
            try_it_action=f"Press {shortcut} in VS Code.",
            expected_result=f"The {title} interface becomes visible.",
        ),
        TutorialStep(
            order=2,
            title="Try the workflow",
            instruction=(
                f"Choose a harmless action in {title} and review its description before running it."
            ),
            try_it_action="Select the demonstrated action; do not confirm destructive operations.",
            expected_result="VS Code previews or completes the selected safe action.",
        ),
        TutorialStep(
            order=3,
            title="Validate and repeat",
            instruction=(
                "Confirm the expected editor state, then repeat the shortcut once from memory."
            ),
            try_it_action="Close the interface and reopen it using the shortcut.",
            expected_result="You can reproduce the workflow without menu navigation.",
        ),
    ]
    quiz = TutorialQuiz(
        question=f"Which shortcut opens {title} in this tutorial?",
        options=[
            QuizOption(id="correct", label=shortcut),
            QuizOption(id="alternative", label="Ctrl+Alt+Delete"),
            QuizOption(id="menu", label="It can only be opened from a menu"),
        ],
        correct_option_id="correct",
        explanation=f"{shortcut} is the direct shortcut used in this guided workflow.",
    )
    return Tutorial(
        id=f"vscode-{topic}",
        title=f"Learn {title}",
        learning_objective=objective,
        why_it_matters=(
            "Using editor-native workflows reduces context switching and repeated manual actions."
        ),
        skill_level=request.skill_level,
        steps=deepcopy(steps),
        quiz=quiz,
        next_recommendation=(
            "Practice this workflow twice, then explore a related command in the Command Palette."
        ),
        voice_text=f"Welcome to Learn {title}. {objective}. Follow the three steps shown.",
        sources=[],
    )


async def generate_any_tutorial(request: TutorialGenerateRequest) -> Tutorial:
    topic = request.topic.lower().replace(" ", "-")
    if topic in CATALOG:
        return generate_tutorial(request)
    documents = await find_official_documentation(request.topic)
    if not documents:
        raise ValueError("No official VS Code documentation matched this topic")
    useful: list[str] = []
    for document in documents:
        sections = document.get("sections", [])
        if not isinstance(sections, list):
            continue
        for section in sections:
            if not isinstance(section, tuple) or len(section) != 2:
                continue
            tag, text = section
            if not isinstance(tag, str) or not isinstance(text, str):
                continue
            if tag in {"p", "li"} and text not in useful:
                useful.append(text)
            if len(useful) == 3:
                break
        if len(useful) == 3:
            break
    while len(useful) < 3:
        useful.append(f"Review the official documentation for {request.topic}.")
    depth = {
        "beginner": "Follow the action slowly and compare the interface with the documentation.",
        "intermediate": "Connect the action to your current workspace workflow.",
        "advanced": "Test the workflow's configuration, shortcut, and edge cases.",
    }[request.skill_level]
    steps = [
        TutorialStep(
            order=index,
            title=f"{request.topic}: step {index}",
            instruction=f"{text[:1500]} {depth}",
            try_it_action=f"Locate and try this {request.topic} capability in VS Code.",
            expected_result=(
                "The documented VS Code behavior is visible without an automatic change."
            ),
        )
        for index, text in enumerate(useful, start=1)
    ]
    return Tutorial(
        id=f"vscode-live-{topic[:60]}",
        title=f"Learn {request.topic}",
        learning_objective=f"Use {request.topic} confidently in Visual Studio Code.",
        why_it_matters="This tutorial was generated from current official VS Code documentation.",
        skill_level=request.skill_level,
        steps=steps,
        quiz=TutorialQuiz(
            question="Which source should you use to verify this workflow as VS Code evolves?",
            options=[
                QuizOption(id="official", label="The linked official VS Code documentation"),
                QuizOption(id="guess", label="An uncited guess"),
                QuizOption(id="automatic", label="An automatic settings change"),
            ],
            correct_option_id="official",
            explanation="The official documentation is the source of truth for current behavior.",
        ),
        next_recommendation=f"Search Aether for a related {request.topic} setting or command.",
        voice_text=(
            f"This adaptive tutorial covers {request.topic} using official "
            "VS Code documentation."
        ),
        sources=[
            TutorialSource(title=str(document["title"]), url=str(document["url"]))
            for document in documents
        ],
    )


def save_progress(request: TutorialProgressRequest) -> TutorialProgressResponse:
    topic = request.tutorial_id.removeprefix("vscode-")
    tutorial = (
        generate_tutorial(TutorialGenerateRequest(topic=topic, skill_level="beginner"))
        if topic in CATALOG
        else None
    )
    quiz_score = None
    if request.quiz_option_id is not None:
        correct = tutorial.quiz.correct_option_id if tutorial else "official"
        quiz_score = float(request.quiz_option_id == correct)
    with connect() as connection:
        connection.execute(
            """
            INSERT INTO tutorial_progress
                (session_id, tutorial_id, current_step, completed, quiz_score, updated_at)
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(session_id, tutorial_id) DO UPDATE SET
                current_step=excluded.current_step,
                completed=excluded.completed,
                quiz_score=COALESCE(excluded.quiz_score, tutorial_progress.quiz_score),
                updated_at=CURRENT_TIMESTAMP
            """,
            (
                request.session_id,
                request.tutorial_id,
                request.step,
                int(request.completed),
                quiz_score,
            ),
        )
        connection.execute(
            "INSERT INTO interaction_events(session_id, event_type, topic) VALUES (?, ?, ?)",
            (
                request.session_id,
                "tutorial_completed" if request.completed else "tutorial_step",
                topic,
            ),
        )
    return TutorialProgressResponse(
        tutorial_id=request.tutorial_id,
        current_step=request.step,
        completed=request.completed,
        quiz_score=quiz_score,
    )

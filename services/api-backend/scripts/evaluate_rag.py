"""Evaluate retrieval against 50 curated VS Code questions."""

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services/api-backend"))

from app.services.knowledge_retriever import get_retriever  # noqa: E402

QUESTIONS = {
    "editing": [
        "How do I use multiple cursors?",
        "How can I format a document?",
        "How do I rename a symbol?",
        "How do I use IntelliSense?",
        "How can I fold code?",
    ],
    "navigation": [
        "How do I go to a definition?",
        "How can I find all references?",
        "How do I navigate back?",
        "How can I search symbols?",
        "How do breadcrumbs work?",
    ],
    "debugging": [
        "How do I add a breakpoint?",
        "How can I inspect variables?",
        "How do I start debugging?",
        "What is a launch configuration?",
        "How do I use the debug console?",
    ],
    "git": [
        "How do I stage a change?",
        "How can I view a diff?",
        "How do I commit in VS Code?",
        "How are merge conflicts resolved?",
        "How do I initialize a repository?",
    ],
    "terminal": [
        "How do I open the integrated terminal?",
        "How do I create another terminal?",
        "How can I split a terminal?",
        "How do I select a terminal profile?",
        "How do terminal links work?",
    ],
    "settings": [
        "How do I open Settings?",
        "What are workspace settings?",
        "How can I edit settings JSON?",
        "How do I change a setting scope?",
        "How can I search settings?",
    ],
    "shortcuts": [
        "How do I see keyboard shortcuts?",
        "How can I customize a keybinding?",
        "What opens the command palette?",
        "How do I remove a keybinding?",
        "How are key conflicts shown?",
    ],
    "extensions": [
        "How do I install an extension?",
        "How can I disable an extension?",
        "How do I find extension details?",
        "How can I update extensions?",
        "What is an extension pack?",
    ],
    "extension-api": [
        "How does an extension activate?",
        "What is the VS Code extension API?",
        "How do extensions register commands?",
        "What is the extension context?",
        "How do extensions contribute features?",
    ],
    "release-notes": [
        "Where are recent VS Code changes documented?",
        "What changed in VS Code 1.127?",
        "Where can I read release notes?",
        "How are new editor features announced?",
        "Where are version updates described?",
    ],
}


def main() -> int:
    retriever = get_retriever()
    rows = []
    for expected_topic, questions in QUESTIONS.items():
        for question in questions:
            result = retriever.search(question, top_k=5)
            topics = {item.topic for item in result.evidence}
            rows.append(
                {
                    "question": question,
                    "expected_topic": expected_topic,
                    "reliable": result.reliable,
                    "relevant_evidence": expected_topic in topics,
                    "confidence": result.confidence,
                    "returned_topics": sorted(topics),
                }
            )
    relevant = sum(row["relevant_evidence"] for row in rows)
    report = {
        "schema_version": "0.1.0",
        "questions": len(rows),
        "relevant": relevant,
        "relevant_evidence_rate": relevant / len(rows),
        "target": 0.8,
        "passed": relevant / len(rows) >= 0.8,
        "results": rows,
    }
    output = REPO_ROOT / "knowledge_base/vscode/evaluation/phase-6-results.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"{relevant}/{len(rows)} relevant ({report['relevant_evidence_rate']:.0%})")
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())

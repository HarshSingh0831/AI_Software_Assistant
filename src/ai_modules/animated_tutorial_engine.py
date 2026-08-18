from typing import Dict, Any, List


class AnimatedTutorialEngine:
    """
    Generates high-graphic interactive animation payloads (SVG/Canvas specs & keyframes)
    for rendering step-by-step visual tutorials inside VS Code Webview panels.
    """

    def generate_tutorial(self, topic: str, user_level: str = "intermediate") -> Dict[str, Any]:
        """
        Builds a structured tutorial payload containing step-by-step graphic keyframes,
        code snippets, and audio/text explanations.
        """
        topic_lower = topic.lower()

        if "two sum" in topic_lower or "hash" in topic_lower or "complexity" in topic_lower:
            return self._build_two_sum_animation_tutorial(user_level)
        elif "multi cursor" in topic_lower or "vscode" in topic_lower:
            return self._build_vscode_multicursor_tutorial(user_level)
        else:
            return self._build_generic_algorithm_tutorial(topic, user_level)

    def _build_two_sum_animation_tutorial(self, user_level: str) -> Dict[str, Any]:
        return {
            "topic": "Optimizing Two Sum: O(N^2) Brute Force to O(N) Hash Map",
            "skill_level": user_level,
            "graphic_type": "canvas_array_hashmap",
            "total_steps": 4,
            "prerequisites": ["Arrays", "Hash Maps / Dictionaries"],
            "steps": [
                {
                    "step_number": 1,
                    "title": "Initial Array & Target Setup",
                    "explanation": "We have an input array [2, 7, 11, 15] and target = 9. We initialize an empty Hash Map.",
                    "code_highlight": "seen = {}",
                    "visual_keyframes": [
                        {"type": "draw_array", "elements": [2, 7, 11, 15], "pointers": {"i": 0}},
                        {"type": "draw_hashmap", "data": {}}
                    ]
                },
                {
                    "step_number": 2,
                    "title": "First Iteration (i = 0, val = 2)",
                    "explanation": "Complement needed = 9 - 2 = 7. Is 7 in Hash Map? No. Store {2: 0}.",
                    "code_highlight": "seen[2] = 0",
                    "visual_keyframes": [
                        {"type": "highlight_element", "index": 0, "color": "#38bdf8"},
                        {"type": "update_hashmap", "key": 2, "value": 0}
                    ]
                },
                {
                    "step_number": 3,
                    "title": "Second Iteration (i = 1, val = 7)",
                    "explanation": "Complement needed = 9 - 7 = 2. Is 2 in Hash Map? YES! Found at index 0.",
                    "code_highlight": "if complement in seen: return [seen[complement], i]",
                    "visual_keyframes": [
                        {"type": "highlight_element", "index": 1, "color": "#4ade80"},
                        {"type": "pulse_hashmap_key", "key": 2, "color": "#4ade80"}
                    ]
                },
                {
                    "step_number": 4,
                    "title": "Result Returned in O(N) Time",
                    "explanation": "Indices [0, 1] returned in single pass O(N) time with O(N) space.",
                    "code_highlight": "return [0, 1]",
                    "visual_keyframes": [
                        {"type": "show_success", "result": "[0, 1]"}
                    ]
                }
            ]
        }

    def _build_vscode_multicursor_tutorial(self, user_level: str) -> Dict[str, Any]:
        return {
            "topic": "VS Code Multi-Cursor Editing Mastery",
            "skill_level": user_level,
            "graphic_type": "editor_simulation",
            "total_steps": 3,
            "steps": [
                {
                    "step_number": 1,
                    "title": "Select First Word",
                    "explanation": "Highlight the variable name you want to duplicate cursors on.",
                    "code_highlight": "Ctrl + D (Cmd + D on Mac)",
                    "visual_keyframes": [{"type": "highlight_word", "line": 1, "word": "user"}]
                },
                {
                    "step_number": 2,
                    "title": "Add Next Matching Occurrence",
                    "explanation": "Press Ctrl + D to add the next matching word cursor automatically.",
                    "code_highlight": "Ctrl + D",
                    "visual_keyframes": [{"type": "add_cursor", "line": 3, "word": "user"}]
                },
                {
                    "step_number": 3,
                    "title": "Simultaneous Multi-Line Typing",
                    "explanation": "Type new variable name to edit all occurrences in parallel instantly.",
                    "code_highlight": "Type replacement text",
                    "visual_keyframes": [{"type": "type_text", "text": "account"}]
                }
            ]
        }

    def _build_generic_algorithm_tutorial(self, topic: str, user_level: str) -> Dict[str, Any]:
        return {
            "topic": f"Interactive Tutorial: {topic}",
            "skill_level": user_level,
            "graphic_type": "generic_canvas",
            "total_steps": 2,
            "steps": [
                {
                    "step_number": 1,
                    "title": "Overview",
                    "explanation": f"Understanding core mechanics of {topic}.",
                    "code_highlight": "# Step 1 Code",
                    "visual_keyframes": []
                },
                {
                    "step_number": 2,
                    "title": "Execution",
                    "explanation": f"Executing algorithm logic for {topic}.",
                    "code_highlight": "# Step 2 Code",
                    "visual_keyframes": []
                }
            ]
        }


if __name__ == "__main__":
    engine = AnimatedTutorialEngine()
    tut = engine.generate_tutorial("two sum algorithm")
    print(f"Generated Graphic Tutorial: {tut['topic']}")
    print(f"Total Interactive Steps: {tut['total_steps']}")

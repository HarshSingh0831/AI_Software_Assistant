from typing import List, Dict, Any


class RecommendationEngine:
    """
    Proactively generates context-aware recommendations (shortcuts, extensions,
    productivity tips, and code optimizations) based on user activity.
    """

    def generate_recommendations(self, context: Dict[str, Any]) -> List[Dict[str, Any]]:
        """
        Processes user editor context and returns ranked recommendations.
        """
        recommendations = []
        file_type = context.get("file_type", "").lower()
        recent_action = context.get("recent_action", "").lower()

        # Keyboard Shortcut Recommendation
        if "select_multiple" in recent_action or "duplicate" in recent_action:
            recommendations.append({
                "type": "shortcut",
                "title": "Use Multi-Cursor Editing",
                "description": "Press 'Ctrl + D' (or 'Cmd + D' on Mac) to select and edit next matching occurrences simultaneously.",
                "shortcut": "Ctrl + D",
                "impact": "High Productivity Boost"
            })

        # Language-Specific Extension Suggestion
        if file_type in ["py", "python"]:
            recommendations.append({
                "type": "extension",
                "title": "Pylance & Black Formatter",
                "description": "Install Pylance for fast IntelliSense and Black Formatter for automatic code formatting on save.",
                "action": "Install Extension",
                "impact": "Code Quality"
            })
        elif file_type in ["js", "ts", "typescript", "javascript"]:
            recommendations.append({
                "type": "extension",
                "title": "ESLint & Prettier",
                "description": "Enable ESLint and Prettier for real-time linting and automatic formatting.",
                "action": "Install Extension",
                "impact": "Code Quality"
            })

        # Default Proactive Tip
        recommendations.append({
            "type": "tip",
            "title": "Quick Command Palette Access",
            "description": "Press 'Ctrl + Shift + P' to access all VS Code commands without navigating menus.",
            "shortcut": "Ctrl + Shift + P",
            "impact": "General Productivity"
        })

        return recommendations


if __name__ == "__main__":
    engine = RecommendationEngine()
    recs = engine.generate_recommendations({"file_type": "python", "recent_action": "select_multiple"})
    print("Generated Recommendations:")
    for r in recs:
        print(f"- [{r['type'].upper()}] {r['title']}: {r['description']}")

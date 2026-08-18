import re

from aether_knowledge.models import Section

BOILERPLATE = (
    "Was this page helpful?",
    "Help us improve",
    "Follow us on",
)


def clean_sections(sections: list[Section]) -> list[Section]:
    cleaned: list[Section] = []
    for section in sections:
        lines = [
            re.sub(r"\s+", " ", line).strip()
            for line in section.content.splitlines()
            if line.strip() and not any(marker in line for marker in BOILERPLATE)
        ]
        content = "\n".join(dict.fromkeys(lines))
        if len(content) >= 80:
            cleaned.append(Section(section.heading.strip(), content))
    return cleaned

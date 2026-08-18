from aether_knowledge.models import Section


def chunk_sections(sections: list[Section], maximum_characters: int = 1_500) -> list[Section]:
    chunks: list[Section] = []
    for section in sections:
        paragraphs = section.content.splitlines()
        buffer: list[str] = []
        size = 0
        part = 1
        for paragraph in paragraphs:
            if buffer and size + len(paragraph) + 1 > maximum_characters:
                chunks.append(Section(f"{section.heading} (part {part})", "\n".join(buffer)))
                part += 1
                buffer = []
                size = 0
            buffer.append(paragraph)
            size += len(paragraph) + 1
        if buffer:
            suffix = f" (part {part})" if part > 1 else ""
            chunks.append(Section(f"{section.heading}{suffix}", "\n".join(buffer)))
    return chunks

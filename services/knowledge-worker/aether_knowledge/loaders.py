import json
from pathlib import Path
from urllib.request import Request, urlopen

import fitz  # type: ignore[import-untyped]
from bs4 import BeautifulSoup

from aether_knowledge.models import Section


def fetch_url(url: str, timeout: float = 20.0) -> tuple[bytes, str]:
    request = Request(url, headers={"User-Agent": "Aether-Capstone-Knowledge-Worker/0.1"})
    with urlopen(request, timeout=timeout) as response:  # noqa: S310 - registry allowlist enforced
        return response.read(), response.headers.get_content_type()


def load_content(content: bytes, content_type: str, source_name: str) -> list[Section]:
    suffix = Path(source_name).suffix.lower()
    if content_type == "application/pdf" or suffix == ".pdf":
        return load_pdf(content)
    text = content.decode("utf-8", errors="replace")
    if content_type == "application/json" or suffix == ".json":
        return [Section("JSON", json.dumps(json.loads(text), indent=2, ensure_ascii=False))]
    if content_type in {"text/markdown", "text/x-markdown"} or suffix in {".md", ".markdown"}:
        return load_markdown(text)
    return load_html(text)


def load_html(text: str) -> list[Section]:
    soup = BeautifulSoup(text, "html.parser")
    for element in soup.select("script, style, nav, header, footer, aside, form, noscript, svg"):
        element.decompose()
    main = soup.find("main") or soup.find("article") or soup.body or soup
    sections: list[Section] = []
    heading = "Overview"
    buffer: list[str] = []
    for element in main.find_all(["h1", "h2", "h3", "p", "pre", "li"]):
        value = element.get_text(" ", strip=True)
        if not value:
            continue
        if element.name in {"h1", "h2", "h3"}:
            if buffer:
                sections.append(Section(heading, "\n".join(buffer)))
                buffer = []
            heading = value
        else:
            buffer.append(value)
    if buffer:
        sections.append(Section(heading, "\n".join(buffer)))
    return sections


def load_markdown(text: str) -> list[Section]:
    sections: list[Section] = []
    heading = "Overview"
    buffer: list[str] = []
    for line in text.splitlines():
        if line.startswith("#"):
            if buffer:
                sections.append(Section(heading, "\n".join(buffer)))
                buffer = []
            heading = line.lstrip("#").strip() or heading
        else:
            buffer.append(line)
    if buffer:
        sections.append(Section(heading, "\n".join(buffer)))
    return sections


def load_pdf(content: bytes) -> list[Section]:
    document = fitz.open(stream=content, filetype="pdf")
    return [
        Section(f"Page {index + 1}", page.get_text("text"))
        for index, page in enumerate(document)
        if page.get_text("text").strip()
    ]

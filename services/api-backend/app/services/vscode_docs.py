from html.parser import HTMLParser
from urllib.parse import quote, urljoin

import httpx

BASE_URL = "https://code.visualstudio.com"


class DocumentationParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[tuple[str, str]] = []
        self.sections: list[tuple[str, str]] = []
        self._href: str | None = None
        self._tag: str | None = None
        self._text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "a":
            self._href = dict(attrs).get("href")
        if tag in {"a", "h1", "h2", "h3", "p", "li"}:
            self._tag = tag
            self._text = []

    def handle_data(self, data: str) -> None:
        if self._tag:
            self._text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag != self._tag:
            return
        text = " ".join(" ".join(self._text).split())
        if tag == "a" and self._href and "/docs/" in self._href and text:
            self.links.append((text, urljoin(BASE_URL, self._href)))
        elif tag in {"h1", "h2", "h3", "p", "li"} and len(text) > 20:
            self.sections.append((tag, text))
        self._href = None
        self._tag = None
        self._text = []


async def find_official_documentation(topic: str) -> list[dict[str, object]]:
    search_url = f"{BASE_URL}/Search?q={quote(topic)}"
    async with httpx.AsyncClient(timeout=12, follow_redirects=True) as client:
        search = await client.get(search_url)
        search.raise_for_status()
        parser = DocumentationParser()
        parser.feed(search.text)
        unique: list[tuple[str, str]] = []
        seen: set[str] = set()
        for title, url in parser.links:
            if url not in seen:
                seen.add(url)
                unique.append((title, url))
            if len(unique) == 3:
                break
        documents: list[dict[str, object]] = []
        for title, url in unique:
            response = await client.get(url)
            response.raise_for_status()
            page = DocumentationParser()
            page.feed(response.text)
            documents.append({"title": title, "url": url, "sections": list(page.sections)})
        return documents

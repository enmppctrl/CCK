"""Check local HTML links, resources and fragment targets."""

from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.links = []
        self.duplicates = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            if attrs["id"] in self.ids:
                self.duplicates.append(attrs["id"])
            self.ids.add(attrs["id"])
        for key in ("href", "src"):
            if key in attrs:
                self.links.append(attrs[key])


def main():
    root = Path(__file__).resolve().parents[1]
    pages = {}
    for path in root.glob("*.html"):
        page = Page()
        page.feed(path.read_text(encoding="utf-8"))
        pages[path.resolve()] = page
    problems = []
    for path, page in pages.items():
        problems.extend(f"{path.name}: duplicate id {item}" for item in page.duplicates)
        for link in page.links:
            url = urlsplit(link)
            if url.scheme or url.netloc:
                continue
            target = (path.parent / unquote(url.path)).resolve() if url.path else path
            if not target.is_file():
                problems.append(f"{path.name}: missing {link}")
            elif url.fragment and (target not in pages or unquote(url.fragment) not in pages[target].ids):
                problems.append(f"{path.name}: missing fragment {link}")
    if problems:
        raise SystemExit("\n".join(problems))
    print(f"OK: {len(pages)} HTML pages, all local links and resources found")


if __name__ == "__main__":
    main()

"""Check shipped Tauri pages do not make font or preconnection network requests."""

import json
import re
from html.parser import HTMLParser
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
REMOTE = re.compile(r"^(?:https?:)?//", re.I)
REMOTE_CSS = re.compile(r"""(?:url\(\s*|@import\s+)["']?\s*(?:https?:)?//""", re.I)


class ResourceLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.remote = []

    def handle_starttag(self, tag, attrs):
        if tag != "link":
            return
        attrs = dict(attrs)
        href = (attrs.get("href") or "").strip()
        if REMOTE.match(href):
            self.remote.append(href)


def main():
    for page in ("widget", "overlay"):
        parser = ResourceLinks()
        parser.feed((ROOT / "src" / f"{page}.html").read_text(encoding="utf-8"))
        if parser.remote:
            raise SystemExit(f"{page}.html links remote resources: {parser.remote}")
        css = (ROOT / "src" / f"{page}.css").read_text(encoding="utf-8")
        if REMOTE_CSS.search(css):
            raise SystemExit(f"{page}.css references remote resources")

    config = json.loads((ROOT / "src-tauri" / "tauri.conf.json").read_text(encoding="utf-8"))
    csp = config["app"]["security"]["csp"]
    directives = {
        part.split()[0]: part.split()[1:]
        for part in csp.split(";")
        if part.strip()
    }
    for directive in ("font-src", "style-src"):
        sources = directives.get(directive, [])
        if "'self'" not in sources or set(sources) - {"'self'", "'unsafe-inline'"}:
            raise SystemExit(f"{directive} must remain local: {sources}")


if __name__ == "__main__":
    main()

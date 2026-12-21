"""Extract actual browser-generated standalone files from test DOM (not handwritten fixtures)."""
from html.parser import HTMLParser
from pathlib import Path
import base64
import sys

class Extract(HTMLParser):
    def __init__(self):
        super().__init__()
        self.name = None
        self.files = {}
    def handle_starttag(self, tag, attrs):
        if tag == "pre":
            name = dict(attrs).get("data-file")
            if name:
                assert name in {"embedded.html", "regenerated.html", "text.html", "pages.html", "board.html", "sheet.html"}
                self.name = name
                self.files[name] = ""
    def handle_data(self, data):
        if self.name:
            self.files[self.name] += data
    def handle_endtag(self, tag):
        if tag == "pre":
            self.name = None

parser = Extract()
parser.feed(Path(sys.argv[1]).read_text())
target = Path(sys.argv[2])
target.mkdir(parents=True, exist_ok=True)
assert set(parser.files) == {"embedded.html", "regenerated.html", "text.html", "pages.html", "board.html", "sheet.html"}
for name, payload in parser.files.items():
    data = base64.b64decode(payload, validate=True)
    (target / name).write_bytes(data)
    print(f"{name}: {len(data)} bytes")

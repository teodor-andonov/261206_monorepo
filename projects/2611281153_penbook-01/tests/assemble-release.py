"""Run the actual Testlab assembler against an isolated Penbook + shared shell tree.
No unrelated prototype builds; the full Pages workflow remains the deployment authority.
"""
from pathlib import Path
import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile

repo = Path(__file__).resolve().parents[2]
folder = "261128_penbook-01"
source = repo / folder
spec = importlib.util.spec_from_file_location("testlab_build", repo / ".github/scripts/build_site.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)
version = json.loads((source / "package.json").read_text())["version"]
commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()
target = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(prefix=".penbook-release-", dir=repo) as scratch:
    build.ROOT = Path(scratch)
    build.OUTPUT = build.ROOT / "dist"
    for name in ("index.html", "site.css", "site.js", "manifest.webmanifest", "sw.js", "prototype-shell.css", "prototype-shell.js"):
        shutil.copy2(repo / name, build.ROOT / name)
    shutil.copytree(repo / "icons", build.ROOT / "icons")
    shutil.copytree(source, build.ROOT / folder, ignore=shutil.ignore_patterns("node_modules", "tests", "__pycache__"))
    sys.argv = ["build_site.py", "--skip-migration-checks"]
    build.main()
    app = build.OUTPUT / folder
    release = json.loads((build.OUTPUT / "release.json").read_text())
    assert release["commit"] == commit
    assert release["projects"][folder] == version
    assert release["projectCommits"][folder] == commit
    index = (app / "index.html").read_text()
    assert index.count('class="testlab-release-id"') == 1
    assert f'data-version="{version}" data-commit="{commit}"' in index
    assert '../prototype-shell.js' in index and '../prototype-shell.css' in index
    assert not (app / "tests").exists()
    for file in (source / "demos").iterdir():
        if file.suffix in (".html", ".json"):
            assert file.read_bytes() == (app / "demos" / file.name).read_bytes(), file.name
    entries = json.loads((build.OUTPUT / "catalog.json").read_text())["projects"]
    assert len(entries) == 1 and entries[0]["icon"] == "notebook-pen"
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        raise ValueError("target must not exist")
    shutil.copytree(build.OUTPUT, target)
print(f"PASS isolated production assembler: v{version} {commit}; all eight demo files byte-identical")

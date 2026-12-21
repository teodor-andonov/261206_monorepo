from pathlib import Path
import re
import shutil
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]

class Structure(unittest.TestCase):
    def test_packaged_standard(self):
        subprocess.run([sys.executable, str(ROOT / "scripts/sync_standard.py"), "--check"], check=True)

    def test_skills_and_references(self):
        names = {"dev-think", "dev-go", "dev-go-auto", "dev-workspace"}
        self.assertEqual({p.name for p in (ROOT / "skills").iterdir() if p.is_dir()}, names)
        for name in names:
            folder = ROOT / "skills" / name
            body = (folder / "SKILL.md").read_text(encoding="utf-8")
            self.assertTrue(body.startswith(f"---\nname: {name}\ndescription: "))
            metadata = (folder / "agents/openai.yaml").read_text(encoding="utf-8")
            self.assertIn(f'  display_name: "{name}"\n', metadata)
            self.assertRegex(metadata, r'(?m)^  short_description: "[^"]+"$')
            self.assertIn("policy:\n  allow_implicit_invocation: false\n", metadata)
            for link in re.findall(r"\]\(([^)]+)\)", body):
                self.assertTrue((folder / link).is_file(), link)
                self.assertTrue((folder / link).resolve().is_relative_to(folder))

    def test_architecture(self):
        doc = (ROOT / "docs/ARCHITECTURE.md").read_text(encoding="utf-8")
        self.assertEqual(re.findall(r"^## (.+)$", doc, re.M), ["WHY", "WHAT", "HOW"])

    def test_standards(self):
        for name in ("documentation.md", "development.md"):
            self.assertTrue((ROOT / "docs" / name).is_file())
        self.assertFalse((ROOT / "docs/standard.md").exists())

    @unittest.skipUnless(shutil.which("pwsh"), "PowerShell 7 required for queue tests")
    def test_dev_go_auto_queue(self):
        subprocess.run(
            ["pwsh", "-NoProfile", "-File", str(ROOT / "tests/test_dev_go_auto.ps1")],
            cwd=ROOT, check=True, timeout=30,
        )

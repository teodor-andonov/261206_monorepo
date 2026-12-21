from pathlib import Path
import argparse

ROOT = Path(__file__).resolve().parents[1]
PACKAGES = {
    "dev-think": ("documentation.md", "development.md"),
    "dev-go": ("development.md",),
    "dev-workspace": ("documentation.md", "development.md"),
}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for skill, names in PACKAGES.items():
        for name in names:
            source = (ROOT / "docs" / name).read_bytes()
            target = ROOT / "skills" / skill / "references" / name
            if args.check:
                if not target.exists() or target.read_bytes() != source:
                    raise SystemExit(f"Stale reference: {target}")
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(source)

if __name__ == "__main__":
    main()

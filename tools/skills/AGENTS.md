# Skills development

- Treat docs/ARCHITECTURE.md as intended reality, GitHub specs/tasks as agreed work, and code/tests as actual reality. Use WHY / WHAT / HOW, glossary and decisions; read relevant sections rather than loading all history.
- Follow docs/documentation.md for knowledge organisation and docs/development.md for issue, Git and delivery conventions.
- Keep skill bodies concise, independently installable, portable and manually invoked; use Codex metadata with matching skill IDs. Keep packaged references synchronised.
- Keep session parsing local-only and dependency-free; never commit logs or checkpoint state.
- Regenerate references with `python scripts/sync_standard.py`; run `python -m unittest discover -s tests -v` before handover. Report unverified behaviour.

# Screenshot cadence and browser-access recheck

Created: 28 October 2026 23:19, Europe/London.

The user questioned browser availability and whether TA Guides requires automatic screenshot setup, then clarified that captures after substantial development runs are sufficient; they need not happen all the time.

Re-read the current TA Guides repository-memory guide, copyable AGENTS template, publishing guidance, and root README through the GitHub connector. They specify fresh rendered screenshots per visual prompt, timestamped in logs/visuals and linked from sessions, and honest reporting if unavailable. The reviewed sections do not require a particular automatic capture runner. This project has written capture instructions but no automatic screenshot runner in its npm checks. The user's clarified cadence now overrides the per-prompt default locally; the central guide repo was not changed.

Browser diagnostics: CUA inventory returned no browsers and “Local browser use is disabled in Work settings”. Direct in-app tab creation returned the same error. The bundled Browser plugin is installed and enabled in local configuration; its trusted Node REPL setup was tried independently and returned the same access error. No settings were modified, alternate browser was launched, or screenshot captured. Plugin enablement alone did not establish permission to control it.

Official OpenAI Browser documentation was checked for the supported desktop-browser route and permission controls: https://learn.chatgpt.com/docs/browser. Current screenshot/real-browser acceptance remains not done. The local Everyday Design candidate still needs representative captures and interaction checks once the connection is available.

Updated AGENTS.md, logs/README.md, logs/next-update.md, and decisions.md for the new cadence. Documentation-only change; no app tests/build rerun or publication needed.

# V4 — minimal editor shell

**Branch:** local `feature/v4`. **Outcome:** implemented the approved editor-only cleanup; full local acceptance passed; human review pending.

The user's markup called for a full-width global bar, a second bar over the central canvas and removal of nested editor frames/annotations. They explicitly clarified that none of the comments applied to the website design. The quiz approved one tabbed left panel, icon tabs/modes and a slim canvas bottom bar. This supersedes the previous four-region shell, without changing the public design system.

The shell now owns global/document menus, panel tabs, Properties grouping and bottom view/status slots. Shared editor helpers provide SVG icons, focus/hover tooltips, keyboard menu dismissal/focus recovery and compact Properties construction. The canvas consumes host control/status slots while retaining its measured-track and transactional gesture logic. The Images module renders only browser content in its tab.

Prototype labels and duplicate canvas headings/toolbars are removed. JSON utilities are in the project menu; scoped technical actions are in the document menu; raw IDs/bindings are Advanced. Required errors and recovery remain visible. The grid picker is an on-demand sidebar control, and image clearing preserves bound owner fields and supports Undo.

Validation: 186 Node tests; public/M8/V3/V4 Chromium journeys; six new UI journeys at three desktop sizes; all 11 release checks in `release/reports/261017-1009_m17-release-audit.json`. Actual screenshot review and usage map: [V4 UI review](../V4_UI_REVIEW.md). Canonical content, shared public renderer/CSS/build are unchanged. Generated captures/reports are ignored local artifacts.

Next: user hands-on/visual review, refinements and a separately approved merge decision. No push, merge, deploy, branch cleanup or automation was performed.

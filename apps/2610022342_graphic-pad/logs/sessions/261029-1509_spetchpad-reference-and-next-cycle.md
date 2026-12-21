# Spetchpad reference and next development recommendation

Created: 29 October 2026 15:09, Europe/London.

The user asked what comes next and shared [Spetchpad](https://notebysebas.github.io/spetchpad/index.html) as a useful reference. Inspected the running page (title: Spetchbook) in the Codex browser, including File, Pages, and View options. This was a focused interface review, not drawing/performance/export acceptance or source inspection.

Observed: visible colour, size and opacity presets beside drawing tools; tooltips with shortcuts; controls to move tools to the other side and hide chrome; a compact active-tool/layer status strip; page navigation; view/display controls; 3D camera/orbit/drawing-plane controls. File menu exposes several 3D formats, Scene JSON, PNG and SVG; actual output quality was not tested. Page navigation exposes page fit, notes and live 3D view. These are observed affordances, not verified end-to-end capabilities.

[Reference screenshot](../visuals/261029-1509_spetchpad-reference.png) is the third-party reference app at the linked URL, not a GP5 screenshot or evidence of implemented GP5 features.

Recommendation: finish the agreed Everyday Design acceptance through one complete three-frame layout workflow: text editing/wrapping, image crop/replace, arrangement, independent frame operations, save/reopen and SVG/PNG/PDF inspection. Fix failures found during that work, then check recovery/interruption, imported-SVG preservation and medium-load performance before merging a tested cycle into main-local. Existing 70-test/build result is historical from the earlier review, not rerun in this discussion.

Candidate learning from the reference: quicker access to remembered colour/stroke presets, less repetitive inspector interaction, clear tool/selection feedback, and predictable view/navigation controls. These are proposals for exploration within the existing compact interface, not an approved new feature list. 3D/orbit/scene formats, a hierarchical Layers panel, and other new product semantics are not adopted. GP5 continues to use ordinary SVG and independent named-view frames.

No application code, publishing branch, or release changed during this reference discussion. The user has not requested publication. Next practical checkpoint remains the end-to-end layout workflow; the reference informs interaction choices without replacing agreed scope.

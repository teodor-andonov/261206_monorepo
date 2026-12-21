# Facade project glossary

**Facade area** — A subdivision group identified by `facade-area` in Rhino User Text on its base and guides.

**Base surface** — The trimmed Rhino B-rep face subdivided into cells for a facade area.

**Radial guide** — A source curve ordered by its outward direction about the shared grid circle. Extrusion along world Z turns it into a cutter.

**Division line** — A source curve ordered by its authored `sequence` within a facade area. Extrusion along world Y turns it into a cutter.

**Grid circle** — The shared reference curve whose authored start and direction establish radial order in both facade areas.

**Cutter** — A finite surface generated from a guide. Its intersection with the base defines a candidate cut.

**Grid cell** — A trimmed face bounded by the facade perimeter, effective cuts, or both.

**Grid edge** — A bounded curve along a cell boundary. An internal edge is shared by its incident cells.

**Review window**. Six radial bays near the reference direction in each facade area. Detail Computes can filter the full tagged grid to this window without renumbering its Elements.

**Panel height**. The greater of the native lengths of the left and right panel side chains. The study excludes canopy-opening cells and reports missing or ambiguous topology.

**Corner deviation**. Perpendicular distance from the fourth corner to the plane through the other three corners.

**Glass family**. Panels of the same authored glazing category that match by edge and diagonal lengths and corner angles within the study tolerances. Left/right reflection is allowed.

# Facade project glossary

**Facade area** — A subdivision group identified by `facade-area` in Rhino User Text on its base and guides.

**Base surface** — The trimmed Rhino B-rep face subdivided into cells for a facade area.

**Radial guide** — A source curve ordered by its outward direction about the shared grid circle. Extrusion along world Z turns it into a cutter.

**Division line** — A source curve ordered by its authored `sequence` within a facade area. Extrusion along world Y turns it into a cutter.

**Grid circle** — The shared reference curve whose authored start and direction establish radial order in both facade areas.

**Cutter** — A finite surface generated from a guide. Its intersection with the base defines a candidate cut.

**Grid cell** — A trimmed face bounded by the facade perimeter, effective cuts, or both.

**Grid edge** — A bounded curve along a cell boundary. An internal edge is shared by its incident cells.

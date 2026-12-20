# Interpolatory cage

Source data: vertex positions, oriented polygon faces, per-edge straight flags and per-edge sharp flags. Vertices have no continuity or normal inputs. Straight edges are exact chords; interpolated edges are balanced biarcs. Sharp / smooth defines intended G0 / G1 across interior seams, independently of edge shape. Open boundary and crease chains use shared circumcircle tangents for curved pairs, a chord tangent for a straight/curved pair, and permit a corner for two non-collinear straight edges. Straight-edge and chain constraints inform the derived vertex normal fields. At ambiguous junctions incompatible planes are diagnosed, not certified as G1.

The existing ribbon solver fills sampled boundaries. Boundary and normal residuals are reported before mesh snapping. Graph-chart failures are reported per face; internal fallback modes are labelled. Output is tessellated preview, not exact NURBS or USD B-rep.

Edit mode: select vertices to move them by gumball or numeric XYZ; select edges to set Straight/Curved and Sharp/Smooth, with multiselect. Seam classification is only available on edges shared by two faces. All nine demos, including crease loops and mixed straight/curved polyline, are retained.

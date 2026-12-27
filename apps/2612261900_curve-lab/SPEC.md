# 0051 · Curve Lab
26 December 2026 · comparative geometry prototype

## Question
Can one vocabulary of Sharp, Smooth and Arc support both precise interpolation and cage modelling? Keep one editable document and camera when switching. Measure the resulting geometry separately from the construction points.

## Experiment
1. Draw an open chain or closed loop on XY. Drag in XY, shift-drag vertically, or edit coordinates. Edit one point or the whole profile. Insert or remove stations. Undo edits.
2. Interpolate through each point. Use centripetal Catmull–Rom for smooth runs. An Arc point specifies the circumcircle tangent. Where tangents agree use a single circle, otherwise join circular pieces or blend into a smooth neighbour. Sharp points break tangency.
3. In control mode preserve sharp corners, use midpoint quadratic B-spline rounding at smooth vertices and tangent circular rounding at arc vertices. Use the largest local setback within the edge budget described below. Preserve open ends.
4. Sweep the same rules across corresponding sections. A shared section carries one crosswise tag. Divide by inserting an editable section, recompute both sides and remove the section to merge. No hidden parent surface. Show the input cage and optional alternate solution.
5. Compare square, rectangle, irregular loop, column, branching example and roof. Check a 100 mm square gives diameters 141.421 and 100 respectively. Verify open endpoints, interpolation, finite degeneracies, shared sections and unchanged inputs on mode switch.

## Limits
Use compatible profile strips with equal station counts, including multiple strips meeting along a common section. The surface is evaluated along profiles first, then across them. Order can affect the shape. Circular sections do not guarantee a rolling-ball fillet or global G1 at branches. Degenerate arcs use straight spans. Division may change shape. General arbitrary boundary filling, CAD interchange and manufacturing tolerances remain separate research questions.

## Implemented scope
Closed loops also support Fill. This rules between opposite perimeter halves, then optionally divides along one shared section from the selected station to the opposite parameter. Change the divider lift and across tag, or merge. This is an experimental fill for simple loops. Highly concave or twisted outlines may fold. Preview bounds are sampled. Mixed Smooth and Arc spans use cubic interpolation with circular tangent at the Arc end. All three branch strips end at the same profile with positional continuity. The viewer uses Three.js vector geometry and orthographic canvas drawing with depth-sorted faces and visible construction lines. Edits are held in memory.

## Run
From the repository root use `npm run dev -w curve-lab` and `npm test -w curve-lab`. For the standalone source folder use Node 24, `npm install`, then `npm run dev`. Choose Blank to sketch. Drag points in Top view for XY, Shift-drag in 3D for Z and right-drag to pan. Extend copies the final section upward by 60 mm. Divide inserts a section after the selected profile or before the last one. Reset restores the current example.

## Second comparison · radius and intersections
Choose Filleted rectangle. In Interpolate, a radius places two tangent contacts and one 45° point per corner. The Sharp tags at contacts terminate the arc construction, but the straight sides and arcs are tangent by construction. The dimensions are 170 × 76 mm. Changing the radius regenerates the twelve stations. Free edits release the recipe. Control mode evaluates the same stations by its usual rules.

Pavilion has five entrances, a twisting roof and an open oculus. Ten longitudinal curves intersect six ring sections at shared parameter stations. Pick a crossing to select its point and section, then change the across tag. Control mode shows evaluated crossings and the gumball stays on the source point. These intersections are constructed by correspondence. There is no general curve intersection solver.

Drag an XYZ gumball axis to translate the selected point. Free drag moves in the screen plane. Orthographic Top, Front and Side views pan on background drag. Use 3D to orbit. F frames without changing direction.

## Third comparison · junctions, radius and multiple curves

Branch has three independent strips. All start at the same evaluated profile. No strip drives the others. A three-way junction has no implicit smooth through-pair. In Control the shared profile itself may round away from its points.

Control Arc uses a tangent setback of radius divided by the tangent of half the inside corner angle. An edge ending in a sharp corner or open end is available in full. Two rounded vertices reserve half each. Auto takes the largest radius inside both allowances, independently of adjacent explicit overrides. A larger override clamps locally. Clear the input to restore Auto. All arcs copies this override within the profile. Across radius applies per evaluated transverse section and can clamp differently along the surface.

In Interpolate an isolated Arc between Sharp neighbours or endpoints can be resized by moving its through-point onto the chosen circular arc midpoint. The chord, side, plane and major/minor choice remain fixed. No independent radius is imposed on coupled spline and biarc runs.

Use New curve, click to draw, then Finish or Enter. Repeat in the same example. Click a curve or use the object selector, then edit the active profile. Objects have independent topology. A visual crossing between separate objects does not create a joint. Inactive surfaces are drawn first, so overlapping surfaces across separate objects do not have unified depth sorting. Wheel zoom is anchored at the cursor. Pinch with two fingers to zoom and pan. Frame fits the construction points of all objects.

## Fourth comparison · direct editing
Control is the default. Keep the Filleted rectangle through-point recipe in Interpolate. The six additional studies cover a square outlet, short return, unequal radii, twisting floors, collapsed poles and five strips sharing a spine. The sphere checks sampled positions only. Collapsed spans and poles can have zero derivatives.

Click a point to select it, Shift-click other points on the same profile or select the profile stroke. The centre gumball translates the selection. Drag Rotate Z or Scale horizontally around the selection centre. Scale changes point positions and keeps explicit millimetre radii. Drag the yellow R handle horizontally to vary selected Arc radii. The handle shows the primary point's effective radius. Other corners clamp independently. Esc during a drag restores geometry. Keys 1–3 assign Sharp, Smooth or Arc. C toggles the cage. The inspector retains numeric entry. Profile hit testing uses screen distance and may select an obscured curve.

## Fifth comparison · isolated geometry experiments
The example picker opens four WebGL 2 studies. These use independent parameter controls. Changing studies resets their parameters, while the original control editor remains mounted.

- Rounded cube and Three radii use six planar quads, twelve cylindrical strips and eight triangular blends. Each corner maps an octant of direction space into a patch. Squared normal components interpolate the adjacent setbacks. The boundaries share samples with the cylinders. Equal radii recover a sphere at that corner. Unequal radii are experimental, without a proof of regularity or G1. The edge index records its direction followed by the signs of the two remaining coordinates.
- Y pipe samples two half-tubes per ray with shared bisector cuts. Inner and outer seams and three outlet rims form a closed mesh. No tangent continuity guarantee at the junction. The wall input specifies outlet thickness.
- Surface split restricts one canopy evaluator to two subdomains. Rebuild discards the interior law and uses a straight ruling from each outer boundary to the shared cut rail. Measure the largest sampled point distance at corresponding parameters, not a Hausdorff distance. The default cut at 42 percent gives 0 mm for Preserve and about 6.91 mm for Rebuild.
- Run npm test to check shared boundary samples and the split comparison. Edge incidence checks do not certify orientation, absence of self-intersection or suitability for fabrication.

## Sixth comparison · surfaces from independent curves

The editor opens on a 4 × 4 network. Separate research studies have their own group. Use Blank, draw and Finish each curve. Select curves with Shift-click on their strokes or the ordered chips. Network and Loft consume the selected definitions, keep the source rows editable, and support Separate curves and undo. Separation loses shared-point constraints, so previously anchored control curves can relax.

Loft follows pick order and normalizes span domains. It aligns open directions by endpoint distances and keeps the authored seam for closed loops. Network requires a complete rectangular crossing pattern with a single intersection per opposing pair and none within a family. Snap to existing points, or cross straight spans in 3D. The command inserts missing straight intersections, detects row families, orders and reverses curves as necessary, and rejects skew or untrimmed inputs. Curved intersections require explicit shared stations. Junction coordinates are shared by identity and survive immutable edits. Control curves receive a smooth correction between stations to pass through crossings, which can change exact radii nearby. Each cell is a Coons blend of its four rails. Matching boundaries give positional continuity only.

Run node benchmark.mjs with Node 24 to compare fresh 49 × 49 and 97 × 97 point grids. All use the same sixteen source positions. The network uses both curve families, the loft one, and the bicubic NURBS uses non-unit weights. The sampled shapes differ. The batched implementation reuses basis values and partial sums, and verifies every result against Three.js. Each median uses 25 timed runs after 10 warmups. Topology, normals, rendering and interaction are excluded. Rendering caches evaluated grids per immutable model and mode.

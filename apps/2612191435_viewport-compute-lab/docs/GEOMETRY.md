# Lightweight geometry contract

Coordinates are metres, Z is up. Geometry is ordinary portable TypeScript data, not a second object database. A curve has a mathematical `definition`, an evaluator on normalized [0,1], and derived line primitives for display. The compatible `points` projection is not the evaluator's source of truth. Straight lines and open/closed polylines are exact; adjacent zero-length segments (distance <= 1e-8 m) and non-finite coordinates are rejected. Inputs are copied, and transforms return new definitions.

Polyline parameters are cumulative path-length fractions. Vertex order is explicit (Ctrl-select points in order or check them in order); a closed polyline adds the last-to-first segment automatically, so do not repeat the first point. The normalized parameter is clamped only within 1e-9 of the endpoint; other out-of-domain values are errors.

Line to vector returns end minus start (displacement, in metres), not a normalized direction. Bent curves must use the explicit Chord command first, and closed-curve endpoint chords are degenerate. Line from vector treats the vector as direction and its separate length as the physical line length. Move uses the full displacement.

Existing saved projects retain their shipped runtime. This increment keeps the old sampled rail path temporarily; the next curve task replaces its mathematical evaluator.

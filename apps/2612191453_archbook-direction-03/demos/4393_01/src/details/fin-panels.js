import { at, clipOutline, outlinePoints } from './fin-profile.js';

const opposite = (normal) => normal.map((value) => -value);

function split(outline, cut, tolerance) {
  return [
    clipOutline(outline, { ...cut, normal: opposite(cut.normal) }, tolerance),
    clipOutline(outline, cut, tolerance),
  ];
}

function panels(profile, tolerance) {
  return profile.regions.flatMap(({ outline, joined }, region) => {
    const result = [];
    let remainder = outline;
    for (const [band, z] of profile.levels.entries()) {
      const [lower, upper] = split(remainder, { point: [0, z], normal: [0, 1] }, tolerance);
      if (lower.length) result.push({ outline: lower, joined, region, band, section: 0 });
      remainder = upper;
    }
    const roof = profile.roofCuts.reduce((pieces, cut) =>
      pieces.flatMap((piece) => split(piece, cut, tolerance).filter((part) => part.length)), [remainder]);
    for (const [section, piece] of roof.entries()) {
      if (piece.length) result.push({ outline: piece, joined, region, band: profile.levels.length, section });
    }
    return result;
  });
}

function curve(cad, span, place, offset) {
  const start = place(span.a, offset), finish = place(span.b, offset);
  return span.center ? cad.ThreePointArc(start, place(at(span, 0.5), offset), finish) : cad.Line(start, finish);
}

function side(cad, outline, profile, offset) {
  const wire = new cad.Wire(outline.map((span) => curve(cad, span, profile.place, offset)), { sort: false });
  try {
    const face = cad.makeFace(wire);
    const normal = face.faces()[0].normalAt().toArray();
    const alignment = normal.reduce((sum, value, index) => sum + value * profile.across[index], 0);
    if (alignment * (offset < 0 ? -1 : 1) > 0) return face;
    try {
      return face.flipped();
    } finally {
      face.dispose();
    }
  } finally {
    wire.dispose();
  }
}

export function nominalFinFaces(cad, profile) {
  return profile.regions.map(({ outline }) => side(cad, outline, profile, 0));
}

function closure(cad, span, place, halfWidth) {
  if (!span.center) {
    return cad.nurbsSurface([
      [place(span.a, -halfWidth), place(span.a, halfWidth)],
      [place(span.b, -halfWidth), place(span.b, halfWidth)],
    ], null, [1, 1]);
  }
  const negative = curve(cad, span, place, -halfWidth);
  const positive = curve(cad, span, place, halfWidth);
  try {
    return cad.ruled(negative, positive);
  } finally {
    negative.dispose();
    positive.dispose();
  }
}

const returnRoles = new Set(['front', 'top', 'bottom']);

function buildPanel(cad, panel, profile, halfWidth, tolerance) {
  const created = [];
  try {
    for (const [role, offset] of [['side-negative', -halfWidth], ['side-positive', halfWidth]]) {
      created.push({ role, shape: side(cad, panel.outline, profile, offset) });
    }
    for (const span of panel.outline) {
      if (returnRoles.has(span.role)) {
        created.push({ role: span.role, shape: closure(cad, span, profile.place, halfWidth) });
      }
    }
    if (!panel.joined || created.length === 2) return created;
    const joined = cad.stitch(created.map(({ shape }) => shape), { tolerance });
    for (const { shape } of created) shape.dispose();
    return [{ role: 'wrap', shape: joined }];
  } catch (error) {
    for (const { shape } of created) shape.dispose();
    throw error;
  }
}

export function buildFinPanels(cad, profile, width, tolerance) {
  const output = [];
  try {
    for (const panel of panels(profile, tolerance)) {
      const { band, section, region } = panel;
      for (const [piece, entry] of buildPanel(cad, panel, profile, width / 2, tolerance).entries()) {
        output.push({ band, section, region, piece, ...entry,
          ...(piece === 0 && { panelOutline: outlinePoints(panel.outline) }) });
      }
    }
    if (!output.length) throw new Error('The fin profile has no usable panels.');
    return output;
  } catch (error) {
    for (const { shape } of output) shape.dispose();
    throw error;
  }
}

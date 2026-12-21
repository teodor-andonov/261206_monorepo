export function validate({ width }) {
  if (!Number.isFinite(width) || width < 2 || width > 20) return 'Rail width must be between 2 and 20 mm.';
}

export function build({ cad, parameters }) {
  const width = parameters.width;
  return [0, 150].map((y, index) => ({
    id: 'edge-' + (index + 1), name: 'Edge rail ' + (index + 1), type: 'rail',
    shape: cad.makeBaseBox(200, width, 6).translate([100, y, -6]),
    width, finish: 'painted',
  }));
}

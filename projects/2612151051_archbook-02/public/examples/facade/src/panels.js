export const controls = [
  { type: 'object', key: 'panels', label: 'Panels', objectType: 'Model', intent: 'write', required: true },
  { type: 'object', key: 'framing', label: 'Framing', objectType: 'Model', intent: 'write', required: true },
  { type: 'object', key: 'cells', label: 'Cells', objectType: 'Model', intent: 'read', required: true },
  { type: 'object', key: 'host', label: 'Host', objectType: 'Model', intent: 'read', required: true },
{ type: 'group', label: 'Construction', controls: [
  { type: 'number', key: 'joint', label: 'Joint inset', min: 0, max: .25, step: .01, default: .035 },
  { type: 'number', key: 'thickness', label: 'Panel thickness (m)', min: .01, step: .01, default: .09 },
  { type: 'number', key: 'frameWidth', label: 'Frame width (m)', min: .01, step: .01, default: .12 },
  { type: 'boolean', key: 'perforated', label: 'Open panels', default: true },
] }];

export function run({ input, config, cad }) {
  const { cells, host, panels, framing, joint = .035, thickness = .09, frameWidth = .12, perforated = true } = config;
  if (!input[host].elements.length) return {};
  if (!Number.isFinite(joint) || joint < 0 || joint > .25) throw new Error('Joint inset must be between 0 and 0.25.');
  const panelElements = [];
  const frameElements = [];
  for (const element of input[cells].elements) {
    const points = element.values.corners;
    const id = element.id;
    const cell = { objectId: cells, elementId: id };
    const frame = { objectId: framing, elementId: id };
    const panel = { objectId: panels, elementId: id };
    const classification = element.values.classification ?? 'Unclassified';
    const opening = perforated ? Math.min(.9, (element.values.opening ?? .38) * (classification === 'Base' ? .65 : 1)) : 0;
    const center = points[0].map((_, axis) => points.reduce((sum, p) => sum + p[axis], 0) / 4);
    const inset = factor => points.map(point => center.map((mid, axis) => mid + (point[axis] - mid)*factor));
    const outer = inset(1 - 2*joint);
    const hole = inset(opening * (1 - 2*joint));
    const surface = [];
    function strip(a,b,c,d) {
      surface.push(cad.extrude([a,b,c],thickness), cad.extrude([a,c,d],thickness));
    }
    if (opening) {
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        strip(outer[i],outer[j],hole[j],hole[i]);
      }
    } else strip(...outer);
    const members = points.map((point, index) => cad.member(point, points[(index + 1) % points.length], frameWidth));
    frameElements.push({ id, values: { members, cell, panel } });
    panelElements.push({ id, values: { surface, cell, frame, classification, opening, thickness, joint } });
  }
  return {
    [panels]: {
      schema: { surface: 'geometry', cell: 'element', frame: 'element', classification: 'text',
        opening: 'number', thickness: 'number', joint: 'number' },
      elements: panelElements,
    },
    [framing]: {
      schema: { members: 'geometry', cell: 'element', panel: 'element' },
      elements: frameElements,
    },
  };
}

import { railSummary } from './summary.js';

export function validate({ clearance }) {
  if (!Number.isFinite(clearance) || clearance < 0) return 'Rail clearance must be nonnegative.';
}

export function build({ inputs, parameters }) {
  const { count, width, outside } = railSummary(inputs.frame.records, parameters.clearance);
  const text = (id, name, x, y, w, value, size = 4) => ({ id, name, type: 'text', x, y, width: w, height: 7, text: value, size });
  return {
    records: [{
      id: 'clearance',
      name: 'Rail clearance',
      type: 'clearance',
      count, width, clearance: parameters.clearance,
      material: { color: '#b64526' },
      parts: [{ lines: new Float32Array([0, outside, 1, 200, outside, 1]) }],
    }],
    elements: [{
      id: 'rail-summary',
      name: 'Rail summary',
      type: 'group',
      x: 10, y: 132, width: 190, height: 22,
      children: [
        { id: 'rail-background', name: 'Background', type: 'rectangle', x: 0, y: 0, width: 190, height: 22, color: '#ece7df' },
        { id: 'rail-indicator', name: 'Width indicator', type: 'rectangle', x: 0, y: 0, width: Math.max(0.1, Math.min(190, width * 5)), height: 2.5, color: '#b64526' },
        { id: 'rail-metrics', name: 'Metrics', type: 'group', x: 6, y: 5, width: 178, height: 15, children: [
          text('rail-count', 'Rail count', 0, 0, 175, count + ' rails · ' + width + ' mm maximum width'),
          text('rail-clearance', 'Clearance', 0, 7, 175, parameters.clearance + ' mm clearance'),
        ] },
      ],
    }],
  };
}

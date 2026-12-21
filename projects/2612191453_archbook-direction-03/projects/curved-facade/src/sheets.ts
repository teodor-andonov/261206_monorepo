import { bind } from './controls.ts';
import type { CanvasContents, CanvasItem, ComputeContext, ComputeControls, ComputeResult } from 'archbook';
import type { FrameSchedule, Models, PanelSchedule } from './facade-models.ts';

type Config = {
  panels: string; frames: string; study: string; schedule: string; detail: string;
  elevation: string; planarity: string; closeUp: string;
};

export const controls = [
  bind('panels', 'Panels'), bind('frames', 'Framing'),
  bind('study', 'Panel rationalisation', 'write', 'Canvas'), bind('schedule', 'Panel schedule', 'write', 'Canvas'),
  bind('detail', 'Typical assembly', 'write', 'Canvas'),
  ...[['elevation', 'Classification view'], ['planarity', 'Planarity view'], ['closeUp', 'Detail view']].map(([key, label]) =>
    ({ key, label, type: 'object', objectType: 'View', required: true } as const)),
] satisfies ComputeControls;

const text = (id: string, x: number, y: number, value: string, size = 4): CanvasItem => ({ id, type: 'text', x, y, text: value, size });
const view = (id: string, objectId: string, x: number, y: number, width: number, height: number, scale: number): CanvasItem =>
  ({ id, type: 'view', x, y, width, height, scale, ref: { objectId } });
const chip = (id: string, x: number, y: number, color: string): CanvasItem => ({ id, type: 'rect', x, y, width: 4, height: 4, color });
const line = (id: string, x: number, y: number, x2: number, y2: number): CanvasItem => ({ id, type: 'line', x, y, x2, y2, strokeWidth: 0.22 });
const title = (name: string, subtitle: string) => [text('title', 12, 9, name, 7), text('subtitle', 12, 20, subtitle), line('header', 12, 28, 408, 28)];

export function run({ input, config }: ComputeContext<Config, Models<PanelSchedule | FrameSchedule>>): ComputeResult {
  const panels = input[config.panels].elements.map(({ id, values }) => {
    if (!('glazed' in values)) throw new Error('Expected a facade panel: ' + id);
    return { id, values };
  });
  const frames = input[config.frames].elements.map(({ id, values }) => {
    if (!('memberType' in values)) throw new Error('Expected a framing member: ' + id);
    return { id, values };
  });
  const glazed = panels.filter(({ values }) => values.glazed);
  const maxPlanarity = Math.max(0, ...panels.map(({ values }) => values.cellPlanarityMm));
  const study: CanvasContents = {
    width: 420, height: 297,
    items: [
      ...title('Panel rationalisation', 'Curved facade · classification and sampled planarity'),
      text('class-heading', 12, 34, 'Panel classification'),
      text('deviation-heading', 213, 34, 'Planarity deviation'),
      view('class-elevation', config.elevation, 12, 42, 195, 150, 1 / 100),
      view('deviation-elevation', config.planarity, 213, 42, 195, 150, 1 / 100),
      line('footer', 12, 196, 408, 196),
      chip('glazed-swatch', 12, 204, '#88b4cb'),
      text('glazed-label', 19, 203, glazed.length + ' glazed panels'),
      chip('opaque-swatch', 12, 214, '#c08a59'),
      text('opaque-label', 19, 213, (panels.length - glazed.length) + ' opaque panels'),
      text('max-deviation', 213, 203, 'Maximum sampled cell deviation: ' + maxPlanarity + ' mm'),
      text('method', 213, 213, '81 samples per cell against its centre tangent plane.'),
      line('scale-bar', 213, 241, 263, 241),
      line('scale-start', 213, 239, 213, 243),
      line('scale-end', 263, 239, 263, 243),
      text('scale-label', 213, 245, '0                                   5 m · 1:100'),
    ],
  };
  const schedule: CanvasContents = {
    width: 420, height: Math.max(140, 55 + (panels.length + 1) * 6),
    items: [
      ...title('Panel schedule', panels.length + ' panels · nominal mid-surface measurements'),
      { id: 'panels', type: 'table', x: 12, y: 34, width: 396, rowHeight: 6,
        headers: ['Panel', 'Class', 'Floor', 'Bay', 'Width (mm)', 'Height (mm)', 'Area (m²)', 'Joint (mm)', 'Deviation (mm)'],
        rows: panels.map(({ id, values: p }) =>
          [id, p.panelClass, p.floor, p.bay, p.widthMm, p.heightMm, p.areaM2, p.joint, p.cellPlanarityMm]) },
    ],
  };
  const member = frames.find(({ values }) => values.memberType === 'Mullion')?.values;
  const detail: CanvasContents = {
    width: 420, height: 220,
    items: [
      ...title('Typical panel assembly', 'Curved facade · panel solids and swept framing'),
      view('close-up', config.closeUp, 12, 33, 260, 165, 1 / 30),
      text('framing', 285, 40, 'T-section aluminium framing', 5),
      text('counts', 285, 51, frames.length + ' mullions and transoms'),
      text('section', 285, 62, member ? member.widthMm + ' × ' + member.depthMm + ' mm typical mullion' : 'No mullion available'),
      text('panels', 285, 80, '26 mm glazing · 80 mm opaque cassette'),
      text('scope', 285, 95, 'Nominal panel and frame envelopes'),
    ],
  };
  return { [config.study]: study, [config.schedule]: schedule, [config.detail]: detail };
}

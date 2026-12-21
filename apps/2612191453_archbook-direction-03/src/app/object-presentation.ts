import { propertyType } from '../tools/project/objects/dataset.ts';
import { drawCanvasElement, readArtworkImage } from './canvas-artwork.ts';
import { renderViewImage, sceneFallbacks, viewportKey, type ObjectStyles, type SceneCamera, type SceneRecord, type SceneRepresentation } from './scene.ts';
import { isDisplayPart } from '../tools/model/display-geometry.ts';
import { validateCanvas, type CanvasItem } from '../tools/project/objects/canvas.ts';
import { isRecord, type Project } from '../tools/project/objects/project.ts';
import type { Snapshot } from '../tools/project/objects/session.ts';
import type { CameraSettings, ModelProperties, ViewSettings } from '../engine/client.ts';
import type { ProjectFiles } from '../tools/project/files.ts';

const color = (value: unknown): value is string => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const millimetres = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };

export function modelRepresentation(project: Project, snapshots: ReadonlyMap<string, Snapshot>, view?: ViewSettings,
  visible?: ReadonlyMap<string, boolean>, preview?: { id: string; state?: Snapshot }): {
    records: SceneRecord[];
    issues: string[];
    representation: SceneRepresentation;
  } {
  const records: SceneRecord[] = [];
  const issues = new Set<string>();
  const byObject = new Map<string, ObjectStyles>();
  const { object, material, surfaces, surfaceEdges, curves, background } = sceneFallbacks;
  const models = view?.models ?? project.objects.filter(item => item.type === 'Model').map(item => item.id);
  const rendering = view?.rendering ?? {};
  const defaultColor = rendering.defaultColor ?? material.color;
  const defaultOpacity = rendering.defaultOpacity ?? material.opacity;
  for (const id of models) {
    const model = project.objects.find(item => item.id === id && item.type === 'Model');
    const state = preview?.id === id ? preview.state : snapshots?.get(id);
    if (!model) { issues.add('Missing Model · ' + id); continue; }
    if (!state || visible?.get(id) === false) continue;
    const { schema, elements } = state.data;
    if (!isRecord(schema) || !elements) continue;
    const properties = view?.properties?.[id] ?? {};
    for (const [key, name] of Object.entries(properties)) {
      const expected = key === 'visibility' ? ['boolean'] : ['text', 'data'];
      const type = propertyType(schema[name]);
      if (!type || !expected.includes(type)) issues.add(model.name + ' · invalid ' + key + ' property ' + name);
    }
    for (const element of elements) {
      const read = <T, U>(key: keyof ModelProperties, expected: string, check: (value: unknown) => value is T, fallback: U) => {
        const name = properties[key];
        if (!name || propertyType(schema[name]) !== expected) return fallback;
        const value = element.values[name];
        if (check(value)) return value;
        issues.add(model.name + ' · invalid or missing value for ' + name);
        return fallback;
      };
      const shown = read('visibility', 'boolean', value => typeof value === 'boolean', true);
      if (!shown) continue;
      const appearance: { color?: unknown; opacity?: unknown } = properties.material && propertyType(schema[properties.material]) === 'text'
        ? { color: read('material', 'text', color, defaultColor) }
        : read('material', 'data', (value): value is Record<string, unknown> => isRecord(value) &&
          (color(value.color) || finite(value.opacity)), {});
      const finish = color(appearance.color) ? appearance.color : defaultColor;
      const opacity = finite(appearance.opacity) ? Math.max(0, Math.min(1, appearance.opacity)) : defaultOpacity;
      const record = { modelId: id, id: element.id, name: element.id,
        parts: Object.entries(element.values).flatMap(([name, value]) =>
          propertyType(schema[name]) === 'geometry' && Array.isArray(value) ? value.filter(isDisplayPart) : []) };
      records.push(record);
      byObject.set(viewportKey(record), {
        object,
        surfaces: { ...surfaces, color: finish, opacity, show: rendering.faces ?? true },
        surfaceEdges: { ...surfaceEdges, show: rendering.edges ?? true },
        curves: { ...curves, ...(properties.material || rendering.defaultColor || rendering.defaultOpacity !== undefined
          ? { color: finish, opacity } : {}) },
      });
    }
  }
  return {
    records, issues: [...issues],
    representation: { byObject, background: rendering.background ? { ...background, color: rendering.background, opacity: 1 } : background },
  };
}

export function viewCamera(settings: CameraSettings | undefined, upAxis: Project['upAxis'], scale?: number): SceneCamera {
  const target = settings?.target ?? [0, 0, 0];
  const direction = settings?.direction ?? (upAxis === 'Y' ? [1, 0.8, 1] : [1, -1, 0.8]);
  const distance = settings?.distance ?? 280;
  const length = Math.hypot(...direction);
  return {
    projection: settings?.projection ?? 'orthographic', target, up: settings?.up,
    position: target.map((value, index) => value + direction[index] * distance / length),
    verticalSize: scale ?? settings?.scale ?? 220, clip: settings?.clip, fov: settings?.fov,
  };
}

export const autoFrameView = (camera?: CameraSettings) => camera?.target === undefined && camera?.scale === undefined && camera?.distance === undefined;

export async function renderObjectCanvas(files: Pick<ProjectFiles, 'readBytes'>, project: Project,
  snapshots: ReadonlyMap<string, Snapshot>, id: string, state = snapshots.get(id), dpi = 96) {
  const canvas = document.createElement('canvas');
  const issues = new Set<string>();
  const sheet = state?.data;
  if (!state || !sheet?.width || !sheet?.height) return { canvas, issues: ['Canvas has no sheet.'] };
  validateCanvas(sheet);
  const { width, height } = sheet;
  if (!width || !height) return { canvas, issues: ['Canvas has no sheet.'] };
  const pixelsPerMm = dpi / 25.4;
  canvas.width = Math.max(1, Math.round(sheet.width * pixelsPerMm));
  canvas.height = Math.max(1, Math.round(sheet.height * pixelsPerMm));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D rendering is unavailable.');
  const ctx: CanvasRenderingContext2D = context;
  ctx.scale(canvas.width / width, canvas.height / height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  const path = new Set([id]);

  async function draw(items: readonly CanvasItem[], owner: Snapshot) {
    for (const item of items) {
      ctx.save();
      try {
        switch (item.type) {
          case 'group':
            ctx.translate(item.x, item.y);
            await draw(item.items, owner);
            break;
          case 'line':
          case 'path': {
            const points: [number, number][] = item.type === 'line' ? [[item.x, item.y], [item.x2, item.y2]] :
              item.points.map(([x, y]) => [item.x + x, item.y + y]);
            ctx.beginPath();
            ctx.moveTo(...points[0]);
            for (const point of points.slice(1)) ctx.lineTo(...point);
            if (item.closed) ctx.closePath();
            if (typeof item.fill === 'string' && item.fill) { ctx.fillStyle = item.fill; ctx.fill(); }
            ctx.strokeStyle = typeof item.stroke === 'string' ? item.stroke : '#303030';
            ctx.lineWidth = finite(item.strokeWidth) ? item.strokeWidth : 0.25;
            ctx.stroke();
            break;
          }
          case 'table': {
            const rowHeight = finite(item.rowHeight) ? item.rowHeight : 5;
            const width = finite(item.width) ? item.width : 80;
            const columns = item.headers.length || 1;
            for (const [row, cells] of [item.headers, ...item.rows].entries()) {
              ctx.strokeStyle = '#aaaaaa';
              ctx.lineWidth = 0.15;
              ctx.strokeRect(item.x, item.y + row * rowHeight, width, rowHeight);
              for (const [index, text] of cells.entries()) drawCanvasElement(ctx, {
                id: item.id, type: 'text', x: item.x + index * width / columns + 1, y: item.y + row * rowHeight + 0.5,
                width: width / columns - 1, height: rowHeight, size: finite(item.size) ? item.size : 3, bold: row === 0, text,
              });
            }
            break;
          }
          case 'image': {
            const image = await readArtworkImage({ files }, item.file);
            try { drawCanvasElement(ctx, item, new Map([[item.id, image]])); }
            finally { image.close(); }
            break;
          }
          case 'view': {
            const placement = project.objects.find(object => object.id === item.ref.objectId && object.type === 'View');
            const view = placement?.type === 'View' ? placement.view : undefined;
            if (!view) throw new Error('Missing View · ' + item.ref.objectId);
            const { records, representation, issues: viewIssues } = modelRepresentation(project, snapshots, view);
            viewIssues.forEach(issue => issues.add(issue));
            const span = item.scale ? item.height / (item.scale * millimetres[project.units]) : undefined;
            const camera = viewCamera(view.camera, project.upAxis, span);
            const image = renderViewImage(camera, records,
              Math.max(1, Math.round(item.width * pixelsPerMm)), Math.max(1, Math.round(item.height * pixelsPerMm)),
              project.upAxis, representation, span === undefined && autoFrameView(view.camera));
            ctx.drawImage(image, item.x, item.y, item.width, item.height);
            break;
          }
          case 'canvas': {
            const id = item.ref.objectId;
            if (path.has(id)) throw new Error('Circular Canvas placement · ' + id);
            if (!project.objects.some(object => object.id === id && object.type === 'Canvas')) throw new Error('Missing Canvas · ' + id);
            const nested = owner.references.get(id);
            if (!nested?.data.width || !nested.data.height) throw new Error('No bound Canvas sheet · ' + id);
            const data = nested.data;
            validateCanvas(data);
            if (!data.width || !data.height) throw new Error('No bound Canvas sheet · ' + id);
            ctx.beginPath();
            ctx.rect(item.x, item.y, item.width, item.height);
            ctx.clip();
            ctx.translate(item.x, item.y);
            ctx.scale(item.width / data.width * (item.scale ?? 1), item.height / data.height * (item.scale ?? 1));
            path.add(id);
            try { await draw(data.items, nested); }
            finally { path.delete(id); }
            break;
          }
          default:
            drawCanvasElement(ctx, { ...item, width: finite(item.width) ? item.width : width - item.x,
              height: finite(item.height) ? item.height : 20 });
        }
      } catch (error) { issues.add(item.id + ' · ' + (error instanceof Error ? error.message : String(error))); }
      finally { ctx.restore(); }
    }
  }
  await draw(sheet.items, state);
  return { canvas, issues: [...issues] };
}

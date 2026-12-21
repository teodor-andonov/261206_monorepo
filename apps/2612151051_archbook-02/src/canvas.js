import { geometryOf } from './dataset.js';
import { colorValue, modelColor } from './view.js';
import { encodeBytes } from './files.js';

const MAX_SIZE = 5000;
const number = value => Number(value.toFixed(3));
const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[character]));
const isSize = value => Number.isFinite(value) && value > 0 && value <= MAX_SIZE;
const hasSize = item => isSize(item.width) && isSize(item.height);
const graphicalTypes = new Set(['line','rect','text','image','table','view','canvas']);

export function validateCanvas(canvas) {
  if (!Object.keys(canvas).length) return;
  if (!hasSize(canvas) || !Array.isArray(canvas.items)) throw new Error('A Canvas requires size and items.');
  const ids = new Set();
  for (const item of canvas.items) {
    if (typeof item.id !== 'string' || !item.id || ids.has(item.id) || !graphicalTypes.has(item.type) ||
        ![item.x, item.y].every(Number.isFinite)) throw new Error('Invalid canvas item: ' + item.id);
    if ((['rect','view','canvas','image'].includes(item.type) && !hasSize(item)) ||
        (item.type === 'line' && ![item.x2, item.y2].every(Number.isFinite)) ||
        (['view','canvas'].includes(item.type) && typeof item.ref !== 'string') ||
        (item.type === 'image' && typeof item.file !== 'string') ||
        (item.type === 'table' && (!Array.isArray(item.headers) || !Array.isArray(item.rows) ||
          !item.rows.every(row => Array.isArray(row) && row.length === item.headers.length)))) {
      throw new Error('Invalid ' + item.type + ' item: ' + item.id);
    }
    ids.add(item.id);
  }
}

function vectorView(view, models, width, height) {
  const dot = (a,b) => a.reduce((sum,x,i)=>sum+x*b[i],0);
  const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
  const unit = a => a.map(x=>x/Math.hypot(...a));
  const direction = unit(view.direction);
  const horizontal = unit(cross(Math.abs(direction[2]) > .99 ? [0,1,0] : [0,0,1],direction));
  const vertical = cross(direction,horizontal);
  const scale = view.scale ?? 25;
  const target = view.target ?? [0,0,0];
  const distance = view.distance ?? scale * 2;
  const [clipNear, far] = view.clip ?? [.01, 1000];
  const near = view.projection === 'perspective' && clipNear === 0 ? Math.min(.001, far / 2) : clipNear;
  const full = [];
  for (const [, data] of models) {
    for (const element of data?.elements ?? []) {
      const color = modelColor(view, data, element, '#242424');
      for (const shape of geometryOf(data, element)) {
        full.push(...shape.lines.map(points => ({
          color, points: points.map(point => {
            const local = point.map((value,i) => value - target[i]);
            return [dot(local,horizontal), dot(local,vertical), distance-dot(local,direction)];
          }),
        })));
      }
    }
  }
  const factor = height / scale;
  const project = ([u,v,z]) => {
    const f = factor * (view.projection === 'perspective' ? distance/z : 1);
    return [number(width/2+u*f), number(height/2-v*f)].join(',');
  };
  function clipLine(a,b) {
    if ((a[2] < near && b[2] < near) || (a[2] > far && b[2] > far)) return undefined;
    const clip = point => {
      const depth = Math.max(near, Math.min(far, point[2]));
      if (depth === point[2]) return point;
      const t = (depth-a[2]) / (b[2]-a[2]);
      return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,depth];
    };
    return [clip(a),clip(b)];
  }
  const paths = [];
  for (const { color, points } of full) {
    const segments = [];
    for (let i=1; i<points.length; i++) {
      const segment = clipLine(points[i-1], points[i]);
      if (segment) segments.push('M' + segment.map(project).join('L'));
    }
    if (segments.length) paths.push('<path d="' + segments.join(' ') + '" stroke="' + color + '"/>');
  }
  return '<g fill="none" stroke-width="0.8">' + paths.join('') + '</g>';
}

function markupText(x, y, text, attributes = '') {
  return '<text x="' + x + '" y="' + y + '"' + attributes + '>' + escape(text) + '</text>';
}

export function composeCanvas(id, resolver, files, stage) {
  const issues = [];
  const references = new Set([id]);
  let rootState;
  try {
    const root = resolver.root(id, 'Canvas', stage);
    rootState = root.state;
    if (root.issue) issues.push(root.issue);
  } catch (error) { return { svg: '', references, issues: [error.message] }; }
  const root = rootState?.data;
  if (!root?.items) return { svg: '', references, issues: [...issues, 'This Canvas has no evaluated composition.'] };

  function reference(parent, id, type, ancestors, dimensions) {
    references.add(id);
    if (type === 'Canvas' && ancestors.includes(id)) {
      throw new Error('Canvas reference cycle · ' + [...ancestors, id].join(' → '));
    }
    const state = resolver.reference(parent, id, type);
    if (type === 'Canvas') {
      const { data } = state;
      if (!data?.items) throw new Error('Canvas has no evaluated composition · ' + id);
      return '<svg width="' + dimensions.width + '" height="' + dimensions.height +
        '" viewBox="0 0 ' + data.width + ' ' + data.height + '" overflow="hidden">' +
        render(state, [...ancestors, id]) + '</svg>';
    }
    const { settings, models, issues: viewIssues } = resolver.view(state);
    if (!settings) throw new Error(viewIssues[0] + ' · ' + id);
    issues.push(...viewIssues);
    for (const [target] of models) references.add(target);
    return '<svg width="' + dimensions.width + '" height="' + dimensions.height + '" overflow="hidden">' +
      vectorView(settings, models, dimensions.width, dimensions.height) + '</svg>';
  }

  function graphic(state, item, ancestors) {
    const ink = colorValue(item.color, '#222222');
    const bounds = ' width="' + item.width + '" height="' + item.height + '"';
    switch (item.type) {
      case 'line': return '<line x2="' + (item.x2-item.x) + '" y2="' + (item.y2-item.y) +
        '" stroke="' + ink + '"/>';
      case 'rect': return '<rect' + bounds + ' fill="' + colorValue(item.fill,'#ffffff') + '" stroke="' + ink + '"/>';
      case 'text': {
        const size = Number.isFinite(item.size) && item.size > 0 ? item.size : 14;
        return String(item.text ?? '').split('\n').map((line,i) =>
          markupText(0,size*(i+1),line,' fill="' + ink + '" font-size="' + size + '"')).join('');
      }
      case 'image': {
        const type = ({ png:'png', jpg:'jpeg', jpeg:'jpeg', webp:'webp' })[item.file.split('.').at(-1).toLowerCase()];
        const data = files.get(item.file);
        if (!type || !(data instanceof Uint8Array)) throw new Error('Missing PNG, JPEG or WebP image · ' + item.file);
        return '<image' + bounds + ' href="data:image/' + type + ';base64,' + encodeBytes(data) + '"/>';
      }
      case 'table': {
        const step = isSize(item.columnWidth) ? item.columnWidth : 100;
        const rowHeight = isSize(item.rowHeight) ? item.rowHeight : 20;
        return [item.headers,...item.rows].map((row,i) => {
          const y = rowHeight*i;
          return '<rect y="' + y + '" width="' + step*row.length + '" height="' + rowHeight +
            '" fill="' + (i === 0 ? '#eeeeee' : '#ffffff') + '" stroke="#c5c5c5"/>' +
            row.map((cell,j) => markupText(j*step+6,y+rowHeight*.72,cell,
              ' fill="' + ink + '" font-size="' + Math.min(rowHeight*.65,13) + '"')).join('');
        }).join('');
      }
      case 'view': return reference(state, item.ref,'View',ancestors,item);
      case 'canvas': return reference(state, item.ref,'Canvas',ancestors,item);
    }
  }
  function render(state, ancestors) {
    const canvas = state.data;
    return '<rect width="' + canvas.width + '" height="' + canvas.height + '" fill="' +
      colorValue(canvas.background, '#ffffff') + '"/>' + canvas.items.map(item => {
      let inner;
      try { inner = graphic(state, item, ancestors); }
      catch (error) {
        issues.push(error.message);
        inner = markupText(0,14,error.message,' fill="#a12626"');
      }
      return '<g transform="translate(' + item.x + ' ' + item.y + ')"' +
        (ancestors.length === 1 ? ' data-item="' + escape(item.id) + '"' : '') + '>' + inner + '</g>';
    }).join('');
  }
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Canvas composition" ' +
    'width="' + root.width + '" height="' + root.height + '" viewBox="0 0 ' + root.width + ' ' + root.height +
    '" font-family="system-ui, sans-serif">' + render(rootState, [id]) + '</svg>';
  return { svg, issues, references };
}

import { ArrowDown, ArrowUp, Plus, X } from 'lucide';
import { objectPropertyOptions } from '../core/object-query.js';
import { objectRef } from '../core/references.js';
import { sceneFallbacks, sceneTargets } from '../core/scene-representation.js';
import { componentOwner } from '../tools/project/components.js';
import { resolveRepresentation } from '../tools/project/representations.js';
import { button, el, field, iconButton, input, select, toolbar } from './dom.js';
import { browserDescriptor } from './project-browser.js';
import { queryEditor, typedControl } from './query-editor.js';
import { activeRepresentation, updateRepresentation } from './representation-controls.js';
import { jsonEqual } from '../core/inspector-data.js';

const names = { object: 'Objects', material: 'Material', surfaces: 'Surfaces', surfaceEdges: 'Surface edges',
  curves: 'Curves and points', background: 'Background', color: 'Colour', opacity: 'Opacity',
  thickness: 'Line weight', unlit: 'Unlit', show: 'Show', visible: 'Visible', locked: 'Locked' };
const boolean = new Set(['show', 'visible', 'unlit', 'locked']);
const label = name => names[name] ?? name;
const heading = text => el('h3', '', text);
const choice = (options, value, onChange) => {
  const control = select(options, value);
  control.onchange = () => onChange(control.value);
  return control;
};

export function representationControls(app, entry, kind, id, item, isDefault) {
  let current = item;
  const problem = el('p', 'error');
  problem.hidden = true;
  function edit(update) {
    try {
      const next = update(current);
      updateRepresentation(app, entry, kind, id, actual => {
        if (!jsonEqual(actual, current)) throw new Error('This definition changed. Reload the current source before editing.');
        return next;
      });
      current = next;
      problem.hidden = true;
      return true;
    } catch (error) {
      problem.textContent = error.message;
      problem.hidden = false;
      return false;
    }
  }
  const name = field('Name', typedControl(item.name, name => edit(item => ({ ...item, name: name.trim() }))));
  const actions = toolbar(button('Activate ' + kind, () => app.run('presentation.activate', kind, id)),
    ...(isDefault ? [el('span', 'muted', 'Project default')]
      : [button('Set as project default', () => app.run('presentation.default', kind, id))]));
  if (kind === 'view') {
    const camera = item.camera;
    const set = (field, value) => {
      if (edit(item => ({ ...item, camera: { ...item.camera, [field]: value } })) &&
          id === activeRepresentation(app, 'view')) app.clearTemporaryCamera();
    };
    const coordinates = (title, key) => [
      heading(title),
      toolbar(...['X', 'Y', 'Z'].map((axis, i) => field(title + ' ' + axis,
        typedControl(camera[key][i], value => set(key, current.camera[key].map((point, index) => index === i ? value : point)))))),
    ];
    return [actions, name, problem,
      field('Projection', choice([['perspective', 'Perspective'], ['orthographic', 'Orthographic']], camera.projection, value => set('projection', value))),
      field('Field of view (°)', typedControl(camera.fov, value => set('fov', value), { min: 0.01 })),
      field('Orthographic height (' + (app.state.project.project.units ?? 'mm') + ')',
        typedControl(camera.verticalSize, value => set('verticalSize', value), { min: 0.001 })),
      ...coordinates('Position', 'position'), ...coordinates('Target', 'target'), ...coordinates('Up', 'up')];
  }
  const records = app.records().filter(record => record.parts?.length);
  const content = el('div');
  const expanded = new Set();
  let stats = [];
  function editScene(update, redraw = false) {
    if (redraw) {
      expanded.clear();
      for (const lens of content.querySelectorAll('.scene-lens[open]')) expanded.add(Number(lens.dataset.lens));
    }
    if (!edit(update)) return;
    if (redraw) draw();
    else updateCounts();
  }
  function updateCounts() {
    const result = resolveRepresentation(records, current);
    stats.forEach((control, index) => {
      const lens = result.lenses[index];
      control.textContent = lens ? lens.matches + ' matched' + (lens.missing ? ' · ' + lens.missing + ' without a mapped value' : '') : '';
    });
  }
  function settings(set, onChange, targets) {
    return targets.flatMap(target => {
      const values = set[target] ?? {};
      return [heading(label(target)), ...sceneTargets[target].map(property => {
        const value = values[property];
        const type = boolean.has(property) ? 'boolean' : property === 'color' ? 'string' : 'number';
        const control = typedControl(value, next => onChange(currentSet => {
          const changed = { ...currentSet?.[target] };
          if (next === undefined) delete changed[property];
          else changed[property] = next;
          return { ...currentSet, [target]: changed };
        }), { type, optional: true, min: property === 'thickness' ? 0.01 : 0 });
        if (property === 'opacity') control.max = '1';
        if (property === 'color') control.placeholder = sceneFallbacks[target][property] ?? sceneFallbacks.material.color;
        return field(label(target) + ' ' + label(property).toLowerCase(), control);
      })];
    });
  }
  function draw() {
    const lenses = current.lenses ?? [];
    stats = lenses.map(() => el('span', 'muted'));
    function lensControls(lens, index) {
      const details = el('details', 'scene-lens inspector-query');
      details.dataset.lens = index;
      details.dataset.disclosure = 'lens-' + index;
      details.open = expanded.has(index);
      const summary = el('summary', '', lens.name + ' ');
      summary.append(stats[index]);
      const setLens = (update, redraw = false) => editScene(scene => ({ ...scene,
        lenses: scene.lenses.map((item, at) => index === at ? update(item) : item) }), redraw);
      const setQuery = query => setLens(item => {
        const { filter, ...other } = item.query ?? {};
        return { ...item, query: { ...other, ...(query.filter && { filter: query.filter }) } };
      });
      const move = delta => editScene(scene => {
        const ordered = [...scene.lenses];
        [ordered[index], ordered[index + delta]] = [ordered[index + delta], ordered[index]];
        const destination = expanded.delete(index + delta);
        if (expanded.delete(index)) expanded.add(index + delta);
        if (destination) expanded.add(index);
        return { ...scene, lenses: ordered };
      }, true);
      const up = iconButton(ArrowUp, 'Move Lens up', () => move(-1));
      up.disabled = index === 0;
      const down = iconButton(ArrowDown, 'Move Lens down', () => move(1));
      down.disabled = index === lenses.length - 1;
      const remove = iconButton(X, 'Delete Lens', () => editScene(scene => {
        const remaining = [...expanded].filter(at => at !== index).map(at => at > index ? at - 1 : at);
        expanded.clear();
        remaining.forEach(at => expanded.add(at));
        return { ...scene, lenses: scene.lenses.filter((_, at) => index !== at) };
      }, true));
      const references = new Map(records.map(record => {
        const ref = objectRef(record.modelId, record.id);
        return [ref.$ref, [ref, (record.name ?? record.id) + ' · ' + record.modelId]];
      }));
      for (const ref of lens.query?.refs ?? []) {
        if (!references.has(ref.$ref)) references.set(ref.$ref, [ref, ref.$ref + ' (unavailable)']);
      }
      const targets = select([...references].map(([key, [, name]]) => [key, name]));
      targets.multiple = true;
      targets.size = Math.min(5, Math.max(2, targets.length));
      const selected = new Set(lens.query?.refs?.map(ref => ref.$ref));
      for (const option of targets.options) option.selected = selected.has(option.value);
      targets.onchange = () => setLens(item => ({ ...item, query: { ...item.query,
        refs: [...targets.selectedOptions].map(option => references.get(option.value)[0]) } }));
      const clearRefs = button('Clear object targets', () => {
        setLens(item => {
          const { refs, ...query } = item.query ?? {};
          return { ...item, query };
        }, true);
      });
      const preset = browserDescriptor(app)?.browserPresets?.[app.activeBrowserPreset?.()];
      const usePreset = button('Use active Browser preset', () => {
        const filter = [...(preset.query?.filter ?? []), ...(preset.components ? [
          { path: ['modelId'], operator: 'in', value: preset.components.map(componentOwner) },
        ] : [])];
        setLens(item => ({ ...item, query: { ...item.query, filter } }), true);
      });
      usePreset.disabled = !preset || !['All', 'Model'].includes(preset.perspective);
      const mapped = lens.set.material?.color;
      const mode = typeof mapped === 'object' ? mapped.mode : 'fixed';
      const options = objectPropertyOptions(records).filter(([, name]) => name !== 'ID');
      const path = lens.query?.groupBy;
      const properties = [...options];
      if (path && !properties.some(([key]) => key === JSON.stringify(path))) properties.push([JSON.stringify(path), path.join(' › ')]);
      const setColour = color => setLens(item => {
        const { color: prior, ...other } = item.set.material ?? {};
        return { ...item, set: { ...item.set, material: { ...other, ...(color !== undefined && { color }) } } };
      });
      const setMode = mode => setLens(item => {
        const color = mode === 'fixed' ? (typeof mapped === 'string' ? mapped : '#808080')
          : mode === 'palette' ? { mode } : { mode: 'ramp', range: [0, 1], from: '#3165ad', to: '#d24529',
            ...(mode === 'bands' && { steps: 5 }) };
        const groupBy = item.query?.groupBy ?? (options.length ? JSON.parse(options[0][0]) : ['type']);
        return { ...item, query: { ...item.query, groupBy }, set: { ...item.set, material: { ...item.set.material, color } } };
      }, true);
      const mapping = [];
      if (mode !== 'fixed') {
        mapping.push(field('Mapping property', choice(properties, JSON.stringify(path),
          value => setLens(item => ({ ...item, query: { ...item.query, groupBy: JSON.parse(value) } })))));
      }
      if (mode === 'ramp') {
        mapping.push(...['Minimum', 'Maximum'].map((name, i) => field(name, typedControl(mapped.range[i], value =>
          setLens(item => ({ ...item, set: { ...item.set, material: { ...item.set.material,
            color: { ...item.set.material.color, range: item.set.material.color.range.map((v, at) => at === i ? value : v) },
          } } }))))),
        ...['from', 'to'].map(key => field(key === 'from' ? 'Low colour' : 'High colour',
          typedControl(mapped[key], value => setLens(item => ({ ...item, set: { ...item.set, material: {
            ...item.set.material, color: { ...item.set.material.color, [key]: value },
          } } }))))));
        if (mapped.steps) {
          const count = typedControl(mapped.steps, steps =>
            setColour({ ...current.lenses[index].set.material.color, steps }), { min: 2, integer: true });
          count.max = '32';
          mapping.push(field('Bands', count));
        }
      }
      if (mode === 'fixed') mapping.push(field('Lens colour', typedControl(mapped, setColour, { type: 'string', optional: true })));
      if (mode !== 'fixed') mapping.push(el('p', 'muted', 'Missing values keep their earlier appearance.'));
      details.append(summary,
        toolbar(field('Enabled', typedControl(lens.enabled !== false, enabled => setLens(item => ({ ...item, enabled })))),
          up, down, remove),
        field('Lens name', typedControl(lens.name, name => { if (setLensName(name)) summary.firstChild.textContent = name.trim() + ' '; })),
        heading('Targets'),
        queryEditor(lens.query, records, setQuery, { keys: [] }),
        field('Explicit objects', targets), toolbar(clearRefs, usePreset),
        heading('Appearance'),
        field('Colour mapping', choice([['fixed', 'Fixed appearance'], ['palette', 'Categorical colour'],
          ['ramp', 'Numeric gradient'], ['bands', 'Numeric bands']], mode === 'ramp' && mapped.steps ? 'bands' : mode, setMode)),
        ...mapping, ...settings(lens.set, update => setLens(item => ({ ...item, set: update(item.set) })),
          ['object', 'surfaces', 'surfaceEdges', 'curves']));
      function setLensName(name) {
        return edit(item => ({ ...item, lenses: item.lenses.map((lens, at) => at === index ? { ...lens, name: name.trim() } : lens) }));
      }
      return details;
    }
    const defaults = el('details', 'inspector-query');
    defaults.dataset.disclosure = 'defaults';
    defaults.open = Boolean(content.querySelector('[data-disclosure=defaults][open]'));
    defaults.append(el('summary', '', 'Scene defaults and background'),
      ...settings(current.defaults ?? {}, update => editScene(scene => ({ ...scene, defaults: update(scene.defaults) })),
        ['object', 'material', 'surfaces', 'surfaceEdges', 'curves', 'background']),
      heading('Lighting'),
      ...[['Ambient intensity', 'ambientIntensity', 2.2], ['Directional intensity', 'sunIntensity', 2]].map(([name, key, fallback]) => {
        const control = typedControl(current.environment?.[key], value => editScene(scene => {
          const environment = { ...scene.environment };
          if (value === undefined) delete environment[key];
          else environment[key] = value;
          return { ...scene, environment };
        }), { type: 'number', optional: true, min: 0 });
        control.placeholder = String(fallback);
        return field(name, control);
      }));
    const inclusion = el('details', 'inspector-query');
    inclusion.dataset.disclosure = 'inclusion';
    inclusion.open = Boolean(content.querySelector('[data-disclosure=inclusion][open]'));
    inclusion.append(el('summary', '', 'Scene inclusion'),
      queryEditor(current.include, records, include => editScene(scene => ({ ...scene, include })), { keys: [] }));
    content.replaceChildren(defaults, inclusion, heading('Lenses'), ...lenses.map(lensControls),
      toolbar(button('Add Lens', () => {
        editScene(scene => {
          expanded.add(lenses.length);
          return { ...scene, lenses: [...lenses, { name: 'Lens ' + (lenses.length + 1), set: {} }] };
        }, true);
      })));
    updateCounts();
  }
  draw();
  content.className = 'inspector-properties';
  return [actions, name, problem, content];
}

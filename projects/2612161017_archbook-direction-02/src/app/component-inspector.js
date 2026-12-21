import { propertyValue } from '../core/object-query.js';
import { isReference, parseReference } from '../core/references.js';
import { inspectComponentCollection } from '../tools/project/component-views.js';
import { authoredResultProperties, compatibleComponentInput } from '../tools/project/components.js';
import { button, el, field, input, select, toolbar } from './dom.js';
import { queryEditor, typedControl } from './query-editor.js';
import { parseSourceJSON } from './source-drafts.js';

const label = name => name
  .replace(/([a-z])([A-Z])(?=[a-z])/g, (_, before, letter) => before + ' ' + letter.toLowerCase())
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/^./, letter => letter.toUpperCase());
const display = value => value == null ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);
const units = { Mm: 'mm', M2: 'm²', Deg: '°' };
function propertyLabel(name) {
  const suffix = name.match(/(?<=.)(Mm|M2|Deg)$/)?.[0];
  return suffix ? label(name.slice(0, -suffix.length)) + ' (' + units[suffix] + ')' : label(name);
}

export function propertyList(title, values, app) {
  return section(title, propertyRows(values, app));
}

function propertyRows(values, app) {
  const list = el('dl', 'property-list');
  const add = (name, value) => {
    const definition = el('dd');
    const reference = app && isReference(value) ? parseReference(value) : undefined;
    if (reference?.kind === 'object') {
      definition.append(button(reference.id, () => app.run('selection.set', { id: reference.id, modelId: reference.modelId }), 'reference-link'));
    } else definition.textContent = display(value);
    list.append(el('dt', '', name), definition);
  };
  for (const [name, value] of Object.entries(values ?? {})) {
    if (value && typeof value === 'object' && !Array.isArray(value) && !value.$ref) {
      for (const [subname, subvalue] of Object.entries(value)) {
        add(label(name) + ' › ' + propertyLabel(subname), subvalue);
      }
    } else add(propertyLabel(name), value);
  }
  return list;
}

function section(title, ...children) {
  const node = el('section', 'inspector-properties');
  node.append(el('h3', '', title), ...children);
  return node;
}

function stageField(app, component, key, name, value) {
  app.editComponent(component, before => {
    const fields = { ...before[key], [name]: value };
    if (value === undefined) delete fields[name];
    return { ...before, [key]: fields };
  });
}

export function componentConfiguration(app, component, entry) {
  const { state, run } = app;
  const { id, definition, path, definitionPath, sourcePath, status, error, count } = component;
  const config = parseSourceJSON(entry.draft);
  const blocks = [toolbar(button('Configuration source', () => run('editor.open', path)))];
  if (!definition) return blocks;
  blocks[0].append(button('Definition source', () => run('editor.open', definitionPath)));
  if (state.components.library().find(item => item.path === definitionPath)?.hasSource) {
    blocks[0].append(button('Implementation', () => run('editor.open', sourcePath)));
  }
  if (error) blocks.push(el('p', 'error', error));
  if (definition.behaviour) blocks.push(el('p', 'muted', definition.behaviour));
  const name = input(config.name);
  name.required = true;
  name.oninput = () => {
    const value = name.value.trim();
    name.setCustomValidity(value ? '' : 'Enter a component name.');
    if (value) app.editComponent(component, before => ({ ...before, name: value }));
  };
  blocks.push(section('Component', field('Name', name)));
  const components = state.components.list();
  const roles = Object.entries(definition.inputs ?? {});
  const inputs = section('Inputs');
  for (const [role, description] of roles) {
    const chosen = config.inputs?.[role] ?? '';
    const options = [['', 'Unconnected'], ...components.filter(other => other.id !== id).map(other => [other.id, other.name])];
    if (!options.some(([id]) => id === chosen)) options.push([chosen, 'Unavailable connection']);
    const connection = select(options, chosen);
    for (const option of connection.options) {
      const upstream = components.find(item => item.id === option.value);
      if (upstream && !compatibleComponentInput(definition, role, upstream.definition)) option.disabled = true;
    }
    connection.onchange = async () => {
      const value = connection.value;
      connection.value = chosen;
      await run('component.connect', id, role, value);
      connection.value = parseSourceJSON(entry.draft).inputs?.[role] ?? '';
    };
    const collection = chosen && components.some(item => item.id === chosen) ? state.components.inspect(chosen).collection : undefined;
    const query = el('details', 'inspector-query');
    query.append(el('summary', '', label(role) + ' query'),
      queryEditor(config.inputQueries?.[role], collection?.objects ?? [], value =>
        stageField(app, component, 'inputQueries', role, Object.keys(value).length ? value : undefined)));
    inputs.append(field(label(role), connection), el('p', 'muted', description), query);
    if (collection) inputs.append(button('Inspect ' + label(role), () => run('component.selectCollection', { componentId: id, role })));
  }
  if (roles.length) blocks.push(inputs);
  const parameters = section('Parameters');
  for (const [name, descriptor] of Object.entries(definition.parameters ?? {})) {
    const value = config.parameters?.[name];
    const description = typeof descriptor === 'string' ? descriptor : descriptor.description;
    const type = typeof descriptor === 'object' ? descriptor.type
      : value === undefined && /(?:integer|number|millimetres|^minimum|denominator|tolerance|width)/i.test(description) ? 'number' : typeof value;
    const editor = typedControl(value, value => stageField(app, component, 'parameters', name, value),
      { ...(typeof descriptor === 'object' && descriptor), type, optional: true, live: true });
    if (value && typeof value === 'object') editor.readOnly = true;
    editor.placeholder = typeof descriptor === 'object' && Object.hasOwn(descriptor, 'default') ? String(descriptor.default) : 'Default';
    const unit = typeof descriptor === 'object' ? descriptor.unit : undefined;
    parameters.append(field(label(name) + (unit ? ' (' + unit + ')' : ''), editor));
    if (description) parameters.append(el('p', 'muted', description));
  }
  if (parameters.children.length > 1) blocks.push(parameters);
  const output = inspectComponentCollection(state.components, { componentId: id }).collection;
  blocks.push(section('Output', el('p', 'muted', [status, count === undefined ? undefined : count + ' objects'].filter(Boolean).join(' · ')),
    el('p', '', definition.output), button('Inspect output', () => run('component.selectCollection', { componentId: id })),
    queryEditor(config.outputQuery, output?.objects ?? [], value =>
      app.editComponent(component, before => ({ ...before, outputQuery: value })))));
  return blocks;
}

export function inspectedCollection(app, source, collection, refs) {
  const objects = new Map(collection?.objects.map(object => [object.id, object]) ?? []);
  const list = el('div', 'inspector-object-list');
  for (const ref of refs.slice(0, 150)) {
    const object = objects.get(ref.id);
    if (!object) continue;
    const values = (collection.properties ?? []).map(path => display(propertyValue(object, path)));
    const entry = button([object.name ?? object.id, ...values].join(' · '), () => app.run('selection.set', ref), 'tree-entry');
    list.append(entry);
  }
  if (refs.length > 150) list.append(el('p', 'muted', 'Showing 150 of ' + refs.length + ' objects. Browse the collection for more.'));
  return [propertyList('Collection', { source: source?.name, status: source?.status, objects: refs.length }), list];
}

export function resultPropertyControls(app, owner, object, names, entry, readOnly) {
  const block = section('Properties');
  function configured(text) {
    const values = authoredResultProperties(parseSourceJSON(text));
    return Object.hasOwn(values, object.id) ? values[object.id] : {};
  }
  const committed = entry ? configured(entry.savedText ?? entry.initialText) : {};
  const values = entry ? configured(entry.draft) : {};
  for (const name of entry ? names : []) {
    const descriptor = owner.definition.exposedProperties[name];
    const options = typeof descriptor === 'object' ? descriptor : {};
    const saved = Object.hasOwn(committed, name) ? committed[name] : undefined;
    const value = Object.hasOwn(values, name) ? values[name] : undefined;
    const evaluated = object[name];
    const defaultValue = options.default ?? evaluated;
    const caption = label(name) + (options.unit ? ' (' + options.unit + ')' : '');
    const info = el('small', 'muted result-property-state');
    const edit = value => app.editComponent(owner, source => {
      const { overrides, ...instance } = source;
      const resultProperties = authoredResultProperties(source);
      const fields = { ...(Object.hasOwn(resultProperties, object.id) ? resultProperties[object.id] : {}), [name]: value };
      if (value === undefined) delete fields[name];
      if (!Object.keys(fields).length) delete resultProperties[object.id];
      return { ...instance, resultProperties: Object.keys(fields).length ? { ...resultProperties, [object.id]: fields } : resultProperties };
    });
    const control = typedControl(value ?? (value === saved ? evaluated : defaultValue), next => {
      edit(next);
      describe(next);
    }, { ...options, type: options.type ?? typeof evaluated, live: true });
    if (control.type === 'number') control.required = true;
    const infoId = 'result-property-state-' + block.children.length;
    info.id = infoId;
    control.setAttribute('aria-describedby', infoId);
    const reset = button('Use default', () => {
      edit(undefined);
      control.value = String(defaultValue ?? '');
      describe(undefined);
    });
    reset.setAttribute('aria-label', 'Use default ' + label(name));
    function describe(next) {
      reset.disabled = next === undefined;
      if (next !== saved) info.textContent = next === undefined ? 'Draft reset' : 'Draft';
      else if (next !== undefined) info.textContent = 'Configured';
      else info.textContent = 'Default';
      if ((next !== undefined && next !== evaluated) || (next === undefined && (next !== saved || owner.status === 'stale'))) {
        info.textContent += ' · Evaluated: ' + display(evaluated);
      }
    }
    describe(value);
    block.append(toolbar(field(caption, control), reset), info);
  }
  if (Object.keys(readOnly).length) {
    block.append(el('p', 'muted', 'Read-only'), propertyRows(readOnly, app));
  }
  return block;
}

export function canvasItemProperties(item, exposed) {
  const { type, text, size, bold, color, align, rect = item, paperScale, legend, objects, children } = item;
  const editable = new Set(exposed);
  const values = {};
  if (type) values.type = type;
  if (text !== undefined && !editable.has('title') && !editable.has('text')) values.text = text;
  for (const dimension of ['x', 'y', 'width', 'height']) {
    if (rect[dimension] !== undefined && ![dimension, 'view' + label(dimension), 'label' + label(dimension)].some(name => editable.has(name))) {
      values[label(dimension) + ' (mm)'] = rect[dimension];
    }
  }
  if (paperScale !== undefined && !editable.has('viewScale') && !editable.has('paperScale')) values['Paper scale'] = '1:' + paperScale;
  if (size !== undefined && !editable.has('size')) values['Text size (mm)'] = size;
  if (bold !== undefined && !editable.has('bold')) values.bold = bold ? 'Yes' : 'No';
  if (color !== undefined && !editable.has('color')) values.color = color;
  if (align !== undefined && !editable.has('align')) values.alignment = align;
  if (legend !== undefined && !editable.has('legend')) values.legend = legend ? 'Yes' : 'No';
  if (objects) values.objects = objects.length;
  if (children) values.elements = children.length;
  return values;
}

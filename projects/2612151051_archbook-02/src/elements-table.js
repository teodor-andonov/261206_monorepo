import { button, node, tooltip } from './dom.js';
import { propertyLabel, propertyType, referenceState } from './dataset.js';
import { referenceButton, referenceLabel } from './identity.js';

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });
const small = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 4 });
const raw = value => typeof value === 'string' ? value : JSON.stringify(value, null, 2);

function display(definition, value, objects) {
  if (value === undefined) return '—';
  switch (propertyType(definition)) {
    case 'number': {
      const formatted = (value !== 0 && Math.abs(value) < .0001 ? small : number).format(value);
      return formatted + (definition.unit ? ' ' + definition.unit : '');
    }
    case 'geometry': return value.length + (value.length === 1 ? ' body' : ' bodies');
    case 'object':
    case 'element': return referenceLabel(objects.get(value.objectId), value.objectId, value.elementId);
    case 'data':
      if (Array.isArray(value)) return '[' + value.length + ' items]';
      if (value && typeof value === 'object') return '{' + Object.keys(value).length + ' fields}';
  }
  return String(value);
}

export function createElementsTable(host, detail) {
  let context;
  let currentData;
  let metadata;
  let currentId;
  let tracks;
  const preferences = new Map();
  let rows = new Map();

  function details(label, value) {
    detail.replaceChildren(node('h3', label), node('pre', value), button('Close', () => detail.close()));
    detail.showModal();
  }

  function update(next) {
    context = next;
    const { id, data, objects } = next;
    const objectNames = JSON.stringify([...objects.values()].map(object => [object.id, object.name]));
    const selected = next.selection;
    if (data === currentData && id === currentId && metadata === objectNames) {
      mark(selected);
      return;
    }
    const scroll = currentId === id && tracks ? [tracks.scrollLeft, tracks.scrollTop] : [0, 0];
    currentData = data;
    currentId = id;
    metadata = objectNames;
    host.replaceChildren();
    rows.clear();
    tracks = undefined;
    if (!data?.elements?.length) {
      host.append(node('p', 'No evaluated elements.'));
      return;
    }

    const prefs = preferences.get(id) ?? { filter: '', key: '', direction: 1 };
    preferences.set(id, prefs);
    const search = node('input', undefined, { type: 'search', value: prefs.filter, placeholder: 'Filter elements' });
    search.setAttribute('aria-label', 'Filter elements');
    const grid = node('table');
    const head = grid.createTHead().insertRow();
    const body = grid.createTBody();
    const columns = Object.entries(data.schema).map(([key, definition]) => ({ key, definition,
      label: propertyLabel(key, definition) + (definition.unit ? ' (' + definition.unit + ')' : '') }));
    const headers = new Map();
    function draw() {
      for (const [key, th] of headers) {
        th.setAttribute('aria-sort', prefs.key === key ? (prefs.direction === 1 ? 'ascending' : 'descending') : 'none');
      }
      const query = prefs.filter.toLowerCase();
      const shown = data.elements.filter(element => !query ||
        [element.id, ...columns.map(({ key, definition }) => display(definition, element.values[key], objects))]
          .some(value => value.toLowerCase().includes(query)));
      shown.sort((a, b) => {
        const key = prefs.key;
        const left = key ? a.values[key] : a.id;
        const right = key ? b.values[key] : b.id;
        return prefs.direction * (typeof left === 'number' && typeof right === 'number' ?
          left - right : (key ? display(data.schema[key], left, objects) : left)
            .localeCompare(key ? display(data.schema[key], right, objects) : right, undefined, { numeric: true }));
      });
      const range = shown.map(element => element.id);
      const fragment = document.createDocumentFragment();
      rows = new Map();
      for (const element of shown) {
        const row = node('tr');
        const selectRow = event => context.pick(id, element.id, {
          extend: event.ctrlKey || event.metaKey, range: event.shiftKey ? range : undefined,
        });
        row.onclick = event => { if (!event.target.closest('button')) selectRow(event); };
        row.insertCell().append(button(element.id, selectRow));
        for (const { key, definition, label } of columns) {
          const value = element.values[key];
          const type = propertyType(definition);
          const summary = display(definition, value, objects);
          const cell = row.insertCell();
          if (value !== undefined && ['object', 'element'].includes(type)) {
            const navigate = referenceButton(objects.get(value.objectId), value.objectId, value.elementId, () => {
              const issue = referenceState(value, context.objects, context.contents);
              if (issue) details(label, issue + '\n' + raw(value));
              else context.pick(value.objectId, value.elementId);
            });
            cell.append(navigate);
          } else if (value !== undefined) {
            cell.append(tooltip(button(summary, () => details(label, type === 'geometry' ?
              value.map((body, index) => 'Body ' + (index + 1) + ' · ' + body.lines.length + ' display paths, ' +
                (body.triangles.length / 3) + ' display triangles').join('\n') || 'No geometry' : raw(value))), 'Show value'));
          } else cell.textContent = summary;
        }
        rows.set(element.id, row);
        fragment.append(row);
      }
      body.replaceChildren(fragment);
      mark(context.selection);
    }
    let tableWidth = 0;
    for (const { key, label } of [{ key: '', label: 'Element' }, ...columns]) {
      const th = node('th', undefined, { scope: 'col' });
      headers.set(key, th);
      const width = Math.min(230, Math.max(95, label.length * 7 + 30));
      th.style.setProperty('--column-width', width + 'px');
      tableWidth += width;
      th.append(button(label, () => {
        if (prefs.key === key) prefs.direction *= -1;
        else Object.assign(prefs, { key, direction: 1 });
        draw();
      }));
      head.append(th);
    }
    grid.style.setProperty('--table-width', tableWidth + 'px');
    search.oninput = () => { prefs.filter = search.value; draw(); };
    tracks = node('div', undefined, { className: 'table-scroll', tabIndex: 0 });
    tracks.setAttribute('aria-label', 'Scrollable element table');
    tracks.append(grid);
    host.append(search, tracks);
    draw();
    [tracks.scrollLeft, tracks.scrollTop] = scroll;
  }
  function mark(selection) {
    for (const [id, row] of rows) {
      const value = String(selection.has(id));
      if (row.getAttribute('aria-selected') !== value) {
        row.setAttribute('aria-selected', value);
        row.cells[0].firstElementChild.setAttribute('aria-pressed', value);
      }
    }
  }
  return { update, reset: () => { preferences.clear(); currentData = undefined; currentId = undefined; } };
}

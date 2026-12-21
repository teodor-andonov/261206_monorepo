import { Plus, X } from 'lucide';
import { objectPropertyOptions, propertyValue } from '../core/object-query.js';
import { button, el, field, iconButton, input, select, toolbar } from './dom.js';

const operators = [
  ['eq', 'Equals'], ['neq', 'Does not equal'], ['strictEq', 'Strictly equals'],
  ['strictNeq', 'Does not strictly equal'], ['gt', 'Greater than'], ['lt', 'Less than'],
  ['in', 'Is one of'], ['contains', 'Contains'],
];

export function typedControl(value, change, { type = typeof value, optional = false, min, integer, live = false } = {}) {
  if (type === 'boolean') {
    const control = select([...(optional ? [['', 'Default']] : []), ['true', 'Yes'], ['false', 'No']], String(value ?? ''));
    control.onchange = () => change(control.value === '' ? undefined : control.value === 'true');
    return control;
  }
  const control = input(value ?? '', type === 'number' ? 'number' : 'text');
  if (type === 'number') {
    control.step = integer ? '1' : 'any';
    if (min !== undefined) control.min = String(min);
  }
  const commit = () => {
    if (!control.validity.valid) return;
    if (optional && control.value === '') change(undefined);
    else if (type !== 'number') change(control.value);
    else if (Number.isFinite(control.valueAsNumber)) change(control.valueAsNumber);
  };
  if (live) control.oninput = commit;
  else control.onchange = commit;
  return control;
}

export function queryEditor(initial, records, change, { keys = ['groupBy', 'sortBy', 'properties'] } = {}) {
  const root = el('div', 'query-editor');
  const options = objectPropertyOptions(records);
  const fields = new Map(options);
  let query = structuredClone(initial ?? {});
  const choose = (path, includeEmpty = false) => {
    const key = JSON.stringify(path);
    const choices = [...fields];
    if (path && !fields.has(key)) choices.push([key, path.join(' › ') + ' (unavailable)']);
    if (includeEmpty) choices.unshift(['', 'Choose a property']);
    return select(choices, key);
  };
  const stage = (key, values) => {
    const controls = () => Array.from(root.querySelectorAll('button, input, select'));
    const focused = controls().indexOf(document.activeElement);
    query = { ...query, [key]: values };
    if (!values.length && key !== 'groupBy' && key !== 'properties') delete query[key];
    change(query);
    draw();
    if (focused !== -1) controls()[focused]?.focus({ preventScroll: true });
  };
  function draw() {
    const filters = query.filter ?? [];
    const filterRows = filters.map((filter, i) => {
      const property = choose(filter.path);
      const operator = select(operators, filter.operator ?? 'eq');
      const options = [...new Map(records.map(record => {
        const value = propertyValue(record, filter.path);
        return [JSON.stringify(value), value];
      })).values()].filter(value => value !== undefined && typeof value !== 'object');
      const set = value => stage('filter', filters.map((item, index) => index === i ? value : item));
      property.onchange = () => {
        const path = JSON.parse(property.value);
        const value = records.map(record => propertyValue(record, path)).find(candidate =>
          candidate != null && typeof candidate !== 'object') ?? '';
        set({ path, value });
      };
      operator.onchange = () => set({ ...filter, operator: operator.value,
        value: operator.value === 'in' ? [filter.value].flat() : Array.isArray(filter.value) ? filter.value[0] ?? '' : filter.value });
      let value;
      if (filter.operator === 'in') {
        const selected = new Set(filter.value.map(item => JSON.stringify(item)));
        value = select([...new Set([...options, ...filter.value])].map(item => [JSON.stringify(item), String(item)]));
        value.multiple = true;
        value.size = Math.min(4, Math.max(2, value.length));
        for (const option of value.options) option.selected = selected.has(option.value);
        value.onchange = () => set({ ...filter, value: [...value.selectedOptions].map(item => JSON.parse(item.value)) });
      } else {
        value = typedControl(filter.value ?? '', next => set({ ...filter, value: next }));
        if (filter.value && typeof filter.value === 'object') value.disabled = true;
      }
      return toolbar(field('Property', property), field('Operator', operator), field('Value', value),
        iconButton(X, 'Remove filter', () => stage('filter', filters.filter((_, index) => index !== i))));
    });
    const addFilter = button('Add filter', () => {
      const path = JSON.parse(options[0][0]);
      const value = records.map(record => propertyValue(record, path)).find(value =>
        value != null && typeof value !== 'object') ?? '';
      stage('filter', [...filters, { path, value }]);
    });
    addFilter.disabled = !options.length;
    root.replaceChildren(...filterRows, toolbar(addFilter));
    for (const key of keys) {
      const label = { groupBy: 'Group by', sortBy: 'Sort by', properties: 'Display properties' }[key];
      const paths = query[key] ?? [];
      const rows = paths.map((path, i) => {
        const control = choose(path);
        control.onchange = () => stage(key, paths.map((path, index) => index === i ? JSON.parse(control.value) : path));
        return toolbar(field(label, control),
          iconButton(X, 'Remove ' + label.toLowerCase(), () => stage(key, paths.filter((_, index) => index !== i))));
      });
      const add = iconButton(Plus, 'Add ' + label.toLowerCase(), () => {
        const path = options.map(([value]) => value).find(value => !paths.some(path => JSON.stringify(path) === value));
        if (path) stage(key, [...paths, JSON.parse(path)]);
      });
      add.disabled = options.every(([value]) => paths.some(path => JSON.stringify(path) === value));
      root.append(...rows, toolbar(el('span', 'muted', label), add));
    }
  }
  draw();
  return root;
}

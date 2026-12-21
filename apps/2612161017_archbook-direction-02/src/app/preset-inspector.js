import { browserPerspectives } from '../tools/project/browser-presets.js';
import { button, el, field, input, select, toolbar } from './dom.js';
import { queryEditor } from './query-editor.js';

export function presetControls(app, entry, id, preset, isDefault) {
  const { state, run } = app;
  const update = change => app.editBrowserPreset(entry, project => {
    const saved = project.browserPresets[id];
    return { ...project, browserPresets: { ...project.browserPresets, [id]: change(saved) } };
  });
  const name = input(preset.name);
  name.required = true;
  name.oninput = () => {
    const value = name.value.trim();
    name.setCustomValidity(value ? '' : 'Enter a preset name.');
    if (value) update(saved => ({ ...saved, name: value }));
  };
  const perspective = select(browserPerspectives, preset.perspective);
  perspective.onchange = () => {
    update(saved => ({ ...saved, perspective: perspective.value }));
    app.revealBrowser?.(undefined, id);
  };
  const scope = select(state.components.list().map(({ id, name }) => [id, name]));
  scope.multiple = true;
  scope.size = Math.max(2, Math.min(5, scope.length));
  for (const option of scope.options) option.selected = preset.components?.includes(option.value) ?? false;
  scope.onchange = () => update(({ components, ...saved }) => {
    const selected = [...scope.selectedOptions].map(option => option.value);
    return selected.length ? { ...saved, components: selected } : saved;
  });
  const setDefault = button('Set as default', () => app.editBrowserPreset(entry, project => ({ ...project, defaultBrowserPreset: id })));
  setDefault.disabled = isDefault;
  const remove = button('Delete preset', () => {
    app.editBrowserPreset(entry, project => {
      const { [id]: removed, ...browserPresets } = project.browserPresets;
      const next = { ...project, browserPresets };
      if (next.defaultBrowserPreset === id) delete next.defaultBrowserPreset;
      return next;
    });
  });
  const section = el('section', 'inspector-properties');
  section.append(field('Name', name), field('Perspective', perspective));
  if (scope.length) section.append(field('Components (empty includes all)', scope));
  section.append(toolbar(button('Duplicate preset', () => run('browser.newPreset', preset)), setDefault, remove));
  const records = app.records().filter(record => !preset.components?.length ||
    preset.components.some(id => record.modelId === 'component:' + id));
  return [section, queryEditor(preset.query, records, query => update(saved => ({ ...saved, query })))];
}

import { Box, Ellipsis, Eye, Focus, Layers3 } from 'lucide';
import { button, el, field, iconButton, input, select, toolbar, treeRow } from './dom.js';
import { showMenu } from './context-menu.js';
import { commandsPanel } from './panels.js';
import { queryEditor } from './query-editor.js';
import { createWorkspace, PANEL_LABELS } from './docking/layout.js';
import { queryCollection } from '../core/collection-query.js';
import { representationSelectors } from './representation-controls.js';
import { representationControls } from './representation-inspector.js';
import { withRepresentationDefaults } from '../tools/project/representations.js';
import './theme.css';
import './style.css';
import './docking/modular-studio-reference.css';

const status = document.querySelector('#example-status');
const report = message => { status.textContent = message; };
const theme = select(['Light', 'Dark'], 'Light');
function applyTheme() { document.documentElement.dataset.theme = theme.value.toLowerCase(); }
theme.onchange = applyTheme;
applyTheme();
document.querySelector('#themes').append(toolbar(field('Theme', theme)));

const length = input('1500', 'number');
length.min = '1';
length.required = true;
const measured = input('18');
measured.readOnly = true;
const visible = input('', 'checkbox');
visible.checked = true;
const save = button('Save changes', () => {
  if (length.reportValidity()) report('Saved width ' + length.value + ' mm.');
}, 'primary');
const disabled = button('Evaluate', () => {});
disabled.disabled = true;
document.querySelector('#fields').append(
  toolbar(field('Panel width (mm)', length), field('Object count', measured),
    field('Finish', select(['Clear', 'Opaque'], 'Clear')), field('Visible', visible)),
  toolbar(save, disabled, iconButton(Focus, 'Frame selection', () => report('Framed selection.'))),
);

const tree = document.querySelector('#tree-example');
let expanded = true;
let selected = 'Panel';
function drawTree(focusDisclosure = false) {
  const choose = label => {
    selected = label;
    group.entry.classList.toggle('selected', selected === 'Glazing');
    item.entry.classList.toggle('selected', selected === 'Panel');
  };
  const group = treeRow({ label: 'Glazing (18)', glyph: Layers3, expanded,
    onToggle: () => { expanded = !expanded; drawTree(true); },
    onSelect: () => choose('Glazing') });
  const item = treeRow({ label: 'Panel', glyph: Box, depth: 1,
    onSelect: () => choose('Panel'),
    onOpen: () => report('Opened panel.') });
  choose(selected);
  const actions = [
    { label: 'Frame', glyph: Focus, action: () => report('Framed panel.') },
    { label: 'Hide', glyph: Eye, action: () => report('Hid panel.') },
    { label: 'Export', disabled: true },
  ];
  const menu = iconButton(Ellipsis, 'Panel actions', () => showMenu(menu, actions));
  item.row.append(menu);
  item.entry.oncontextmenu = event => {
    event.preventDefault();
    showMenu(item.entry, actions, { x: event.clientX, y: event.clientY });
  };
  tree.replaceChildren(...(expanded ? [group.row, item.row] : [group.row]));
  if (focusDisclosure) group.disclosure.focus();
}
drawTree();

const commands = [
  { id: 'frame', label: 'Frame selection', icon: Focus, available: () => true, visible: () => true },
  { id: 'evaluate', label: 'Evaluate', icon: Layers3, available: () => false, visible: () => true },
];
commandsPanel(document.querySelector('#command-example'), {
  commands: { list: () => commands },
  run: id => report(commands.find(command => command.id === id).label),
})();

const objects = [
  { id: 'panel-1', finish: 'Opaque', floor: 1 },
  { id: 'panel-2', finish: 'Glazed', floor: 2 },
  { id: 'panel-3', finish: 'Glazed', floor: 3 },
];
const queryExample = document.querySelector('#query-example');
const count = el('p', 'muted');
count.setAttribute('aria-live', 'polite');
const initial = { filter: [{ path: ['finish'], value: 'Glazed' }], groupBy: [['floor']] };
const updateCount = query => { count.textContent = 'Matching panels: ' + queryCollection({ objects }, query).objects.length; };
queryExample.append(queryEditor(initial, objects, updateCount), count);
updateCount(initial);

const presentationExample = document.querySelector('#representation-example');
const descriptor = withRepresentationDefaults({
  units: 'mm', scenes: { review: { name: 'Panel review', lenses: [{
    name: 'Panel finish', query: { groupBy: ['finish'] }, set: { material: { color: { mode: 'palette' } } },
  }] } },
});
const entry = { draft: JSON.stringify(descriptor) };
const exampleApp = {
  state: { project: { project: descriptor }, activeView: 'default', activeScene: 'review' },
  drafts: { get: () => entry, has: () => true },
  records: () => objects.map(object => ({ ...object, modelId: 'panel', parts: [{}] })),
  editSource(_entry, text) { entry.draft = text; selectors.update(); },
  clearTemporaryCamera() {},
  run(id) { report(id === 'presentation.activate' ? 'Activated the example definition.' : 'Use Model to save or activate project definitions.'); },
};
const selectors = representationSelectors(exampleApp);
selectors.update();
const inspectExample = select(['View', 'Scene'], 'Scene');
const inspectorExample = el('div', 'typed-inspector');
inspectExample.onchange = () => {
  const source = JSON.parse(entry.draft);
  const kind = inspectExample.value.toLowerCase();
  const id = kind === 'view' ? source.defaultView : source.defaultScene;
  const definitions = kind === 'view' ? source.views : source.scenes;
  inspectorExample.replaceChildren(...representationControls(exampleApp, entry, kind, id, definitions[id], true));
};
inspectExample.onchange();
presentationExample.append(selectors.root, toolbar(field('Inspector example', inspectExample)), inspectorExample);

const host = document.querySelector('#dock-example');
const panels = Object.fromEntries(Object.entries(PANEL_LABELS).map(([id, label]) => {
  const panel = el('div', 'panel');
  panel.append(el('p', 'muted', label));
  return [id, panel];
}));
const docks = createWorkspace(host, panels, () => {}, stackId => {
  const trigger = document.activeElement;
  if (!trigger) return;
  showMenu(trigger, docks.listPanels().map(id => ({ label: PANEL_LABELS[id], action: () => docks.activate(id, stackId) })));
}, () => {});

import { ChevronDown, ChevronRight, Eye, EyeOff, File, FileCode, Folder, FolderOpen } from 'lucide';
import { button, icon, iconButton, node, select } from './dom.js';
import { objectTypes } from './project.js';
import { objectIcon } from './identity.js';

function treeRow(label, symbol, depth, action, toggle, open) {
  const row = node('div', undefined, { className: 'tree-row' });
  row.style.setProperty('--depth', depth);
  const disclosure = toggle ? iconButton(open ? ChevronDown : ChevronRight, (open ? 'Collapse ' : 'Expand ') + label, toggle, undefined, open ? 'Collapse' : 'Expand') :
    node('span', undefined, { className: 'tree-arrow' });

  const entry = button(label, action);
  entry.className = 'tree-entry';
  if (toggle) {
    disclosure.setAttribute('aria-expanded', String(open));
    entry.setAttribute('aria-expanded', String(open));
  }
  entry.prepend(icon(symbol));
  row.append(disclosure, entry);
  return { row, entry };
}

export function createExplorer(host, menu) {
  const collapsedTypes = new Set();
  const folders = new Set(['src']);
  const rows = new Map();
  let signature;
  let latest;
  let previousPath;
  function openMenu(entry, event, choices) {
    event.preventDefault();
    if (menu.matches(':popover-open')) menu.hidePopover();
    menu.replaceChildren(...choices.map(([label, action]) => button(label, () => {
      menu.hidePopover();
      latest.execute(action);
    })));
    menu.showPopover();
    const rect = entry.getBoundingClientRect();
    menu.style.left = Math.max(0, Math.min(event.clientX || rect.left, innerWidth - menu.offsetWidth)) + 'px';
    menu.style.top = Math.max(0, Math.min(event.clientY || rect.bottom, innerHeight - menu.offsetHeight)) + 'px';
    menu.querySelector('button')?.focus();
  }
  function filesTree(paths) {
    const root = new Map();
    for (const path of paths) {
      let parent = root;
      for (const [i, part] of path.split('/').entries()) {
        if (!parent.has(part)) parent.set(part, { path: path.split('/').slice(0, i + 1).join('/'), children: new Map() });
        parent = parent.get(part).children;
      }
    }
    function walk(children, depth) {
      for (const [name, item] of [...children].sort(([a, left], [b, right]) =>
        Number(!!right.children.size) - Number(!!left.children.size) || a.localeCompare(b))) {
        const open = folders.has(item.path);
        const toggle = item.children.size ? () => {
          if (!folders.delete(item.path)) folders.add(item.path);
          signature = undefined;
          update(latest);
          rows.get(item.path)?.firstElementChild.focus();
        } : undefined;
        const mark = toggle ?? (() => latest.pickFile(item.path));
        const { row, entry } = treeRow(name, toggle ? (open ? FolderOpen : Folder) :
          (/\.(?:js|json)$/i.test(name) ? FileCode : File), depth, mark, toggle, open);
        if (!toggle) {
          entry.ondblclick = () => latest.openFile(item.path);
          entry.oncontextmenu = event => openMenu(entry, event, [['Download source file', () => latest.openFile(item.path)]]);
        }
        rows.set(item.path, row);
        host.append(row);
        if (toggle && open) walk(item.children, depth + 1);
      }
    }
    walk(root, 0);
  }
  function update(context) {
    latest = context;
    const { perspective, objects, paths, path, selected, active, hidden, stages, staleObjects } = context;
    const stateOf = id => stages.get(id)?.state ?? (staleObjects.has(id) ? 'stale' : undefined);
    const visible = objects.filter(object => perspective === 'Project' || perspective === object.type);
    if (perspective === 'Files' && path && path !== previousPath) {
      const parts = path.split('/');
      for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join('/'));
    }
    previousPath = path;
    const key = JSON.stringify([perspective, perspective === 'Files' ? [paths, [...folders]] :
      [[...collapsedTypes], visible.map(o => [o.id, o.name, o.type, active === o.id, hidden(o.id), stateOf(o.id)])]]);
    if (signature !== key) {
      signature = key;
      rows.clear();
      const mode = select(['Project', ...objectTypes, 'Files'].map(name => [name, name]), perspective, name => latest.setPerspective(name));
      mode.setAttribute('aria-label', 'Explorer perspective');
      host.replaceChildren(mode);
      if (perspective === 'Files') filesTree(paths);
      function appendObject(object, depth) {
        const { id, type, name } = object;
        const { row, entry } = treeRow(name, objectIcon[type], depth, () => latest.pick(id));
        const state = stateOf(id);
        row.classList.toggle('active', active === id);
        row.classList.toggle('hidden-model', type === 'Model' && hidden(id));
        if (['error', 'stale', 'blocked', 'incomplete'].includes(state)) {
          entry.setAttribute('aria-description', stages.get(id)?.message || state);
          const marker = node('span', '!', { className: 'row-status' });
          marker.setAttribute('aria-hidden', 'true');
          entry.append(marker);
        }
        const activate = () => latest.activate(id);
        entry.ondblclick = activate;
        entry.onkeydown = event => {
          if (event.key === 'Enter' && event.ctrlKey) {
            event.preventDefault();
            activate();
          }
        };
        entry.oncontextmenu = event => openMenu(entry, event, latest.contextActions(id));
        if (type === 'Model' || type === 'View' || type === 'Canvas') {
          const shown = type === 'Model' ? !hidden(id) : active === id;
          const label = (type === 'Model' ? (shown ? 'Hide ' : 'Show ') : (shown ? 'Deactivate ' : 'Activate ')) + name;
          const control = iconButton(shown ? Eye : EyeOff, label,
            () => type === 'Model' ? latest.toggleVisibility(id) : latest.toggleActivation(id), shown,
            type === 'Model' ? (shown ? 'Hide' : 'Show') : (shown ? 'Deactivate' : 'Activate'));
          row.append(control);
        }
        rows.set(id, row);
        host.append(row);
      }
      if (perspective === 'Project') {
        for (const type of objectTypes) {
          const open = !collapsedTypes.has(type);
          const toggle = event => {
            const disclosure = event.currentTarget.classList.contains('icon-button');
            if (!collapsedTypes.delete(type)) collapsedTypes.add(type);
            update(latest);
            host.querySelector('[data-object-group="' + type + '"] ' +
              (disclosure ? '.icon-button' : '.tree-entry')).focus();
          };
          const { row } = treeRow(type + ' Objects', objectIcon[type], 0, toggle, toggle, open);
          row.dataset.objectGroup = type;
          host.append(row);
          if (open) for (const object of visible.filter(object => object.type === type)) appendObject(object, 1);
        }
      } else {
        for (const object of visible) appendObject(object, 0);
      }
    }
    for (const [id, row] of rows) {
      row.querySelector('.tree-entry').setAttribute('aria-pressed', String(id === (perspective === 'Files' ? path : selected)));
    }
  }
  return update;
}

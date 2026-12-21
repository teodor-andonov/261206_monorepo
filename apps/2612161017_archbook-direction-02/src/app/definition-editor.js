import { Ellipsis, Focus, Minus, Plus, Scan } from 'lucide';
import { button, el, iconButton, toolbar } from './dom.js';
import { showMenu } from './context-menu.js';
import { dependencyLayers, dependencyRoutes } from './definition-layout.js';
import { selectedObjects } from './selection.js';
import { componentOwner } from '../tools/project/components.js';
import { collectionRefs } from '../tools/project/component-views.js';
import { parseSourceJSON } from './source-drafts.js';

const transport = 'application/x-archbook-component';

export function definitionEditor(panel, app) {
  const { state, run } = app;
  const evaluate = button('Evaluate All', () => run('component.evaluateAll'));
  const automatic = button('Auto evaluate', () => app.setAutoComponents(!app.autoComponents));
  const plan = button('Create planned component', () => run('component.plan'));
  const body = el('div', 'definition-body');
  body.tabIndex = 0;
  body.setAttribute('aria-label', 'Dependency graph');
  panel.append(toolbar(evaluate, automatic, plan, iconButton(Minus, 'Zoom out', () => zoom(scale / 1.2)),
    iconButton(Plus, 'Zoom in', () => zoom(scale * 1.2)), iconButton(Focus, 'Fit graph', fit)), body);
  let files, signature, graph, releaseRoutes, initialFit, scale = 1, left = 0, top = 0;
  let nodes = new Map();

  function position() {
    graph.style.transform = `translate(${left}px, ${top}px) scale(${scale})`;
  }

  function zoom(next, x = body.clientWidth / 2, y = body.clientHeight / 2) {
    if (!graph) return;
    next = Math.max(.08, Math.min(4, next));
    const ratio = next / scale;
    left = x + (left - x) * ratio;
    top = y + (top - y) * ratio;
    scale = next;
    position();
  }

  function fit() {
    if (!graph) return;
    scale = Math.max(.08, Math.min(body.clientWidth / graph.offsetWidth, body.clientHeight / graph.offsetHeight, 1));
    left = Math.max(0, (body.clientWidth - graph.offsetWidth * scale) / 2);
    top = Math.max(0, (body.clientHeight - graph.offsetHeight * scale) / 2);
    position();
  }

  body.addEventListener('wheel', event => {
    if (!graph) return;
    event.preventDefault();
    const bounds = body.getBoundingClientRect();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? body.clientHeight : 1;
    zoom(scale * Math.exp(-event.deltaY * unit / 500), event.clientX - bounds.left, event.clientY - bounds.top);
  }, { passive: false });
  body.onpointerdown = event => {
    if (!graph || (event.button !== 1 && (event.button !== 0 || event.target.closest('.definition-card')))) return;
    event.preventDefault();
    body.setPointerCapture(event.pointerId);
    const [x, y, startLeft, startTop] = [event.clientX, event.clientY, left, top];
    body.classList.add('panning');
    body.onpointermove = move => {
      left = startLeft + move.clientX - x;
      top = startTop + move.clientY - y;
      position();
    };
    body.onlostpointercapture = () => {
      body.onpointermove = null;
      body.classList.remove('panning');
    };
  };

  function reveal(card) {
    const viewport = body.getBoundingClientRect();
    const bounds = card.getBoundingClientRect();
    if (bounds.left >= viewport.left && bounds.right <= viewport.right &&
        bounds.top >= viewport.top && bounds.bottom <= viewport.bottom) return;
    left += (viewport.left + viewport.right - bounds.left - bounds.right) / 2;
    top += (viewport.top + viewport.bottom - bounds.top - bounds.bottom) / 2;
    position();
  }

  body.onfocusin = event => {
    const card = event.target.closest('.definition-card');
    if (card && event.target.matches(':focus-visible')) reveal(card);
  };

  function componentMenu(component) {
    const { id, path, definition, status } = component;
    return [
      { label: 'Inspect', action: () => run('component.configure', id) },
      { label: 'Evaluate', disabled: app.busy || status === 'planned', action: () => run('component.evaluate', id) },
      { label: 'Force evaluate', disabled: app.busy || status === 'planned', action: () => run('component.force', id) },
      { label: 'Edit source', action: () => run('editor.open', path) },
      { label: 'Duplicate linked', disabled: app.busy || !definition, action: () => run('component.copy', id, 'linked') },
      { label: 'Duplicate independent', disabled: app.busy || !definition, action: () => run('component.copy', id, 'independent') },
      { label: 'Make independent', disabled: app.busy || !definition, action: () => run('component.copy', id, 'make') },
      { label: 'Export outputs', disabled: app.busy || status !== 'ready', action: () => run('component.export', id) },
      { label: 'Remove instance', disabled: app.busy, action: () => run('component.delete', { id }) },
    ];
  }

  function card(component) {
    const { id, path, name, definition, status, count, error, inputs, draft } = component;
    const card = el('article', 'definition-card');
    card.dataset.component = id;
    const nameButton = button(name, () => run('selection.resource', path), 'definition-name');
    nameButton.ondblclick = () => run('component.configure', id);
    const menu = iconButton(Ellipsis, name + ' actions', () => showMenu(menu, componentMenu(component)));
    const isolate = iconButton(Scan, 'Isolate ' + name + ' outputs', () => {
      const { collection } = state.components.inspect(id);
      if (collection?.objects.length) run('selection.isolate', collectionRefs(collection));
    });
    isolate.disabled = !count;
    card.oncontextmenu = event => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      showMenu(menu, componentMenu(component), { x: event.clientX, y: event.clientY });
    };
    const heading = el('div', 'definition-card-heading');
    heading.append(nameButton, isolate, menu);
    const summary = el('div', 'definition-status muted', [status,
      count === undefined ? undefined : count + ' objects', draft ? 'draft' : undefined].filter(Boolean).join(' · '));
    summary.title = error ?? '';
    const ports = el('div', 'graph-ports');
    const inputsColumn = el('div', 'graph-inputs');
    const inputPorts = new Map();
    for (const role of new Set([...Object.keys(definition?.inputs ?? {}), ...Object.keys(inputs)])) {
      const port = button(role, () => run('component.selectCollection', { componentId: id, role }), 'graph-port');
      port.title = inputs[role] ? 'Connected to ' + (state.components.list().find(item => item.id === inputs[role])?.name ?? inputs[role])
        : 'Unconnected';
      port.setAttribute('aria-label', 'Input ' + role);
      port.addEventListener('dragover', event => {
        if (!app.busy && event.dataTransfer.types.includes(transport)) event.preventDefault();
      });
      port.ondrop = event => {
        event.preventDefault();
        const source = event.dataTransfer.getData(transport);
        if (source) run('component.connect', id, role, source);
      };
      port.oncontextmenu = event => {
        event.preventDefault();
        showMenu(port, [
          { label: 'Configure input', action: () => run('component.configure', id) },
          { label: 'Disconnect', disabled: !inputs[role] || app.busy, action: () => run('component.connect', id, role) },
        ], { x: event.clientX, y: event.clientY });
      };
      inputPorts.set(role, port);
      inputsColumn.append(port);
    }
    const output = button('Output', () => run('component.selectCollection', { componentId: id }), 'graph-port graph-output');
    output.draggable = true;
    output.ondragstart = event => { event.dataTransfer.setData(transport, id); event.dataTransfer.effectAllowed = 'link'; };
    ports.append(inputsColumn, output);
    card.append(heading, summary, ports);
    nodes.set(id, { card, nameButton, component, inputPorts, output });
    return card;
  }

  function update() {
    const components = (state.components?.list() ?? []).map(component => {
      const entry = app.drafts.get(component.path);
      if (!entry || !app.drafts.has(entry)) return component;
      try { return { ...component, inputs: parseSourceJSON(entry.draft).inputs ?? {}, draft: true }; }
      catch { return { ...component, draft: true }; }
    });
    if (files !== state.project?.files) {
      files = state.project?.files;
      signature = undefined;
      scale = 1;
      left = top = 0;
      initialFit = true;
    }
    const next = JSON.stringify(components);
    if (signature !== next) {
      signature = next;
      releaseRoutes?.();
      nodes = new Map();
      graph = undefined;
      if (!components.length) body.replaceChildren(el('p', 'empty',
        state.project ? 'Add an available definition from Browser or create a planned component.' : 'Open a project.'));
      else {
        const layers = dependencyLayers(components);
        graph = el('div', 'definition-graph');
        position();
        body.replaceChildren(graph);
        for (const [index, layer] of layers.entries()) {
          const column = el('div', 'definition-layer');
          column.append(el('div', 'definition-stage', 'Stage ' + (index + 1)), ...layer.map(card));
          graph.append(column);
        }
        releaseRoutes = dependencyRoutes(graph, nodes, layers);
      }
    }
    if (initialFit && graph && body.clientWidth && body.clientHeight) {
      fit();
      initialFit = false;
    }
    const selection = state.selection;
    const selected = selection?.componentId ?? selection?.collection?.componentId;
    const focus = nodes.has(selected) ? selected : undefined;
    const origins = new Set(selectedObjects(state).map(({ modelId }) => modelId));
    const upstream = new Set();
    if (focus) {
      upstream.add(focus);
      for (const id of upstream) {
        for (const source of Object.values(nodes.get(id)?.component.inputs ?? {})) upstream.add(source);
      }
    }
    for (const [id, { card, nameButton, inputPorts, output }] of nodes) {
      card.classList.toggle('selected', id === focus);
      card.classList.toggle('graph-origin', id !== focus && origins.has(componentOwner(id)));
      card.classList.toggle('graph-unrelated', Boolean(focus && !upstream.has(id)));
      nameButton.setAttribute('aria-pressed', String(selection?.componentId === id));
      for (const [role, port] of inputPorts) port.setAttribute('aria-pressed',
        String(selection?.collection?.componentId === id && selection.collection.role === role));
      output.setAttribute('aria-pressed', String(selection?.collection?.componentId === id && !selection.collection.role));
    }
    for (const edge of graph?.querySelectorAll('[data-edge-source]') ?? []) {
      const { edgeSource: source, edgeTarget: target } = edge.dataset;
      edge.classList.toggle('graph-unrelated', Boolean(focus &&
        !(upstream.has(source) && upstream.has(target))));
    }
    plan.disabled = automatic.disabled = !state.project || app.busy;
    evaluate.disabled = !components.length || app.busy;
    automatic.setAttribute('aria-pressed', String(app.autoComponents));
  }
  app.revealComponent = path => {
    update();
    const card = [...nodes.values()].find(({ component }) => component.path === path)?.card;
    if (card) reveal(card);
  };
  return update;
}

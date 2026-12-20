import { ArrowLeft, Plus } from 'lucide';
import { button, iconButton, node } from './dom.js';
import { computeCard } from './compute-card.js';
import { stackId } from './project.js';
import { identity, referenceButton } from './identity.js';

export function createInspector(host) {
  const show = { read: true, write: true };
  return ctx => {
    const { object, file } = ctx;
    host.replaceChildren();
    const heading = node('div', undefined, { className: 'inspector-head' });
    if (ctx.canGoBack) heading.append(iconButton(ArrowLeft, 'Previous inspection', ctx.back));
    if (!object) {
      if (file) {
        heading.append(node('h3', file.path.split('/').at(-1)));
        host.append(heading, node('p', file.path),
          node('p', file.content === undefined ? 'Missing source' : typeof file.content === 'string' ? 'Text source' : 'Binary source'));
        if (file.content !== undefined) host.append(button('Download source file', () => ctx.openFile(file.path)));
      } else {
        host.append(heading, node('p', 'Select an object or source file in Explorer.'));
      }
      return;
    }

    const label = node('h3');
    label.append(identity(object));
    heading.append(label);
    const identifiers = node('details', undefined, { className: 'object-identifiers' });
    identifiers.append(node('summary', object.type + ' Object ID'), node('code', object.id));
    host.append(heading, identifiers);
    if (object.type === 'Compute') {
      host.append(computeCard(object, ctx.computeContext(object)));
      const pending = ctx.objects.filter(target => ctx.role(object.id, target.id) === 'pending' &&
        target.stack?.some(entry => stackId(entry) === object.id));
      if (pending.length) host.append(node('h3', 'Pending bindings'));
      for (const target of pending) host.append(referenceButton(target, target.id, undefined, () => ctx.pick(target.id)));
      return;
    }

    const data = ctx.data;
    if (object.type === 'View' && data?.models) {
      for (const issue of ctx.viewIssues()) host.append(node('p', issue));
      host.append(node('p', data.projection + ' · ' + (data.style ?? 'shaded') + ' · ' + (data.scale ?? 25) + ' model units high'));
      for (const id of data.models) {
        const target = ctx.objectFor(id);
        host.append(target?.type === 'Model' ? referenceButton(target, id, undefined, () => ctx.pick(id)) : node('p', 'Missing Model · ' + id));
      }
    }
    if (object.type === 'Canvas' && data?.items) {
      host.append(node('p', data.width + ' × ' + data.height + ' · ' + data.items.length + ' items'));
      for (const issue of ctx.composition().issues) host.append(node('p', issue));
      for (const item of data.items) {
        const target = ctx.objectFor(item.ref);
        const itemControl = button(item.id + ' · ' + item.type, () => ctx.selectCanvasItem(item.id));
        itemControl.setAttribute('aria-pressed', String(item.id === ctx.canvasItem));
        host.append(itemControl);
        if (target && item.id === ctx.canvasItem) host.append(referenceButton(target, target.id, undefined, () => ctx.pick(target.id)));
      }
    }
    const title = node('div', undefined, { className: 'stack-title' });
    const filter = role => {
      const label = node('label');
      const input = node('input', undefined, { type: 'checkbox', checked: show[role] });
      input.onchange = () => { show[role] = input.checked; applyFilters(); };
      label.append(input, 'Show ' + role);
      return label;
    };
    title.append(node('h3', 'Compute stack'), filter('read'), filter('write'),
      iconButton(Plus, 'Add compute to ' + object.name, () => ctx.add(object), undefined, 'Add compute'));
    const status = node('p', '', { className: 'stack-filter-status', role: 'status', hidden: true });
    const cards = [];
    function applyFilters() {
      let hidden = 0;
      for (const card of cards) {
        card.hidden = show[card.dataset.role] === false;
        hidden += Number(card.hidden);
      }
      status.hidden = hidden === 0;
      status.textContent = hidden + (hidden === 1 ? ' entry hidden by filters' : ' entries hidden by filters');
    }
    host.append(title, status);
    for (const [index, entry] of object.stack.entries()) {
      const compute = ctx.objectFor(stackId(entry));
      if (!compute) continue;
      const preview = ctx.isPreview(object.id, compute.id);
      cards.push(computeCard(compute, ctx.computeContext(compute), {
        objectId: object.id, name: object.name, role: ctx.role(compute.id, object.id), index, count: object.stack.length, preview,
        move: offset => ctx.move(object, index, offset),
        detach: () => ctx.detach(object, compute),
        togglePreview: () => ctx.togglePreview(object.id, compute.id),
      }));
    }
    host.append(...cards);
    applyFilters();
  };
}

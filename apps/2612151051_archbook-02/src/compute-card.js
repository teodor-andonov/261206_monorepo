import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, CirclePower, Eye, EyeOff, ExternalLink, FileCode, Pause, Play, RefreshCw, Unlink } from 'lucide';
import { button, icon, iconButton, node } from './dom.js';
import { renderControls } from './controls.js';
import { identity } from './identity.js';

export function computeCard(compute, context, participation) {
  const { stage, module } = context;
  const key = participation ? participation.objectId + '/' + compute.id : compute.id;
  const card = node('div');
  card.className = 'compute-card';
  card.dataset.role = participation?.role ?? '';
  const state = stage?.state ?? 'pending';
  const details = node('div');
  let open = context.expanded.get(key) ?? !participation;
  const summary = button(undefined, () => {
    open = !open;
    context.expanded.set(key, open);
    updateDisclosure();
  });
  summary.className = 'compute-disclosure';
  const arrow = node('span');
  function updateDisclosure() {
    summary.setAttribute('aria-expanded', String(open));
    arrow.replaceChildren(icon(open ? ChevronDown : ChevronRight));
    details.hidden = !open;
  }
  updateDisclosure();
  summary.append(arrow, identity(compute), node('small', participation ?
    (participation.role === 'read' ? 'Read only' : participation.role === 'write' ? 'Write' : 'Pending binding') + ' · ' + state : state));
  const tools = node('div', undefined, { className: 'stack-actions' });
  const enabled = compute.enabled !== false;
  tools.append(iconButton(CirclePower, (enabled ? 'Disable ' : 'Enable ') + compute.name, context.toggleEnabled, enabled, enabled ? 'Disable' : 'Enable'),
    iconButton(compute.paused ? Play : Pause, (compute.paused ? 'Resume ' : 'Pause ') + compute.name, context.togglePaused, !!compute.paused, compute.paused ? 'Resume' : 'Pause'),
    iconButton(RefreshCw, 'Recompute ' + compute.name, context.recompute, undefined, 'Recompute'));
  if (participation) {
    const up = iconButton(ArrowUp, 'Move ' + compute.name + ' up', () => participation.move(-1), undefined, 'Move up');
    const down = iconButton(ArrowDown, 'Move ' + compute.name + ' down', () => participation.move(1), undefined, 'Move down');
    up.disabled = participation.index === 0;
    down.disabled = participation.index === participation.count - 1;
    tools.append(
      iconButton(participation.preview ? EyeOff : Eye, (participation.preview ? 'Close preview of ' : 'Preview stage of ') + compute.name,
        participation.togglePreview, participation.preview, participation.preview ? 'Close preview' : 'Preview stage'),
      up, down, iconButton(Unlink, 'Clear bindings to ' + participation.name, participation.detach, undefined, 'Clear bindings'),
      iconButton(ExternalLink, 'Inspect ' + compute.name, context.inspect, undefined, 'Inspect'));
  }
  const source = iconButton(FileCode, 'Locate source ' + compute.source, context.locateSource, undefined, 'Locate source');
  source.classList.add('source-link');
  source.append(node('span', compute.source));
  const body = node('div', undefined, { className: 'compute-parameters' });
  try { body.append(...renderControls(module, compute, context)); }
  catch (error) { body.append(node('p', 'Invalid compute controls · ' + error.message)); }
  details.append(source);
  if (stage?.message) details.append(node('p', stage.message, { className: 'compute-message' }));
  details.append(body);
  card.append(summary, tools, details);
  return card;
}

import { Box, ScanEye, Square, Workflow } from 'lucide';
import { button, icon, node, tooltip } from './dom.js';

export const objectIcon = { Model: Box, Compute: Workflow, View: ScanEye, Canvas: Square };

export function referenceLabel(object, id = object?.id, elementId) {
  return (object?.name ?? id) + (elementId === undefined ? '' : ' / ' + elementId);
}

export function identity(object, id = object?.id, elementId) {
  const label = node('span', undefined, { className: 'object-identity' });
  if (object) label.append(icon(objectIcon[object.type]));
  label.append(node('span', referenceLabel(object, id, elementId)));
  return label;
}

export function referencePicker(input, targetForValue) {
  const picker = node('span', undefined, { className: 'reference-picker' });
  const symbol = node('span');
  const update = () => {
    const target = targetForValue(input.value);
    symbol.hidden = !target;
    symbol.replaceChildren(...(target ? [icon(objectIcon[target.type])] : []));
  };
  update();
  input.addEventListener('change', update);
  picker.append(symbol, input);
  return picker;
}

export function referenceButton(object, id, elementId, navigate) {
  const control = button(undefined, navigate);
  control.append(identity(object, id, elementId));
  control.setAttribute('aria-label', 'Inspect ' + referenceLabel(object, id, elementId));
  return tooltip(control, 'Inspect');
}

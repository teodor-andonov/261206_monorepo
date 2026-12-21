import { ChevronDown, ChevronRight, createElement } from 'lucide';

export function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

export function button(label, handler, className = '') {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}

export function icon(glyph) {
  return createElement(glyph, { class: 'ui-icon', 'aria-hidden': 'true', focusable: 'false' });
}

export function iconButton(glyph, label, handler, className = '') {
  const node = button(label, handler, 'icon-button ' + className);
  node.replaceChildren(icon(glyph));
  node.setAttribute('aria-label', label);
  node.title = label;
  return node;
}

export function field(label, input) {
  const node = el('label', 'field');
  if (input.tagName === 'SELECT' && !input.hasAttribute('aria-label') && !input.hasAttribute('aria-labelledby')) {
    input.setAttribute('aria-label', label);
  }
  node.append(el('span', '', label), input);
  return node;
}

export function input(value = '', type = 'text') {
  const node = el('input');
  node.type = type;
  node.value = value;
  return node;
}

export function select(options, value) {
  const node = el('select');
  for (const option of options) {
    const [key, label] = Array.isArray(option) ? option : [option, option];
    node.add(new Option(label, key, false, key === value));
  }
  return node;
}

export function toolbar(...children) {
  const node = el('div', 'toolbar');
  node.append(...children);
  return node;
}

export function treeRow({ label, glyph, depth = 0, expanded, onToggle, onSelect, onOpen }) {
  const row = el('div', 'tree-row');
  row.style.paddingInlineStart = depth * 12 + 'px';
  const disclosure = onToggle
    ? iconButton(expanded ? ChevronDown : ChevronRight, (expanded ? 'Collapse ' : 'Expand ') + label, onToggle, 'tree-arrow')
    : el('span', 'tree-arrow');
  if (onToggle) disclosure.setAttribute('aria-expanded', String(expanded));
  const entry = onSelect ? button(label, onSelect, 'tree-entry') : el('span', 'tree-entry', label);
  if (glyph) entry.prepend(icon(glyph));
  if (onOpen) {
    entry.ondblclick = onOpen;
    entry.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || !event.ctrlKey) return;
      event.preventDefault();
      onOpen(event);
    });
  }
  row.append(disclosure, entry);
  return { row, disclosure, entry };
}

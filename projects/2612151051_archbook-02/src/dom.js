import { createElement } from 'lucide';

export const byId = id => document.getElementById(id);

export function node(tag, text, props = {}) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return Object.assign(element, props);
}

export const button = (text, onclick) => node('button', text, { type: 'button', onclick });

export function field(label, input, onCommit) {
  if (onCommit) input.onchange = () => onCommit(input);
  if (!input.hasAttribute('aria-label')) input.setAttribute('aria-label', label);
  const wrapper = node('label', label);
  wrapper.append(input);
  return wrapper;
}

export function select(options, value, onChange) {
  const control = node('select');
  for (const [key, label] of options) control.append(new Option(label, key));
  control.value = value;
  control.onchange = () => onChange(control.value);
  return control;
}

export const icon = glyph => createElement(glyph, { class: 'ui-icon', 'aria-hidden': 'true', focusable: 'false' });

export function tooltip(control, text) {
  control.dataset.tooltip = text;
  return control;
}

export function installTooltips() {
  const tip = node('div', undefined, { className: 'app-tooltip', popover: 'manual' });
  tip.setAttribute('aria-hidden', 'true');
  document.body.append(tip);
  let hovered, focused, active, timer;

  function update() {
    const target = hovered ?? focused;
    if (target === active) return;
    dismiss();
    active = target;
    if (!target) return;
    timer = setTimeout(() => {
      if (!target.getClientRects().length) return;
      const rect = target.getBoundingClientRect();
      tip.textContent = target.dataset.tooltip;
      tip.showPopover();
      tip.style.left = Math.max(4, Math.min(rect.left, innerWidth - tip.offsetWidth - 4)) + 'px';
      tip.style.top = (rect.bottom + tip.offsetHeight + 8 < innerHeight ?
        rect.bottom + 4 : Math.max(4, rect.top - tip.offsetHeight - 4)) + 'px';
    }, 150);
  }

  function dismiss() {
    clearTimeout(timer);
    if (tip.matches(':popover-open')) tip.hidePopover();
    active = undefined;
  }

  const anchor = target => target?.closest?.('[data-tooltip]');
  document.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    hovered = anchor(event.target);
    update();
  });
  document.addEventListener('pointerout', event => {
    if (event.pointerType === 'touch') return;
    hovered = anchor(event.relatedTarget);
    update();
  });
  document.addEventListener('focusin', event => { focused = anchor(event.target); update(); });
  document.addEventListener('focusout', event => { focused = anchor(event.relatedTarget); update(); });
  document.addEventListener('pointerdown', dismiss);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') dismiss(); });
  document.addEventListener('scroll', dismiss, true);
  new MutationObserver(() => {
    if (!active || active.getClientRects().length) return;
    if (hovered === active) hovered = undefined;
    if (focused === active) focused = undefined;
    update();
  }).observe(document.body, { childList: true, subtree: true });
}

export function iconButton(glyph, label, handler, pressed, hint = label) {
  const control = button('', handler);
  control.className = 'icon-button';
  control.setAttribute('aria-label', label);
  if (pressed !== undefined) control.setAttribute('aria-pressed', String(pressed));
  control.append(icon(glyph));
  return tooltip(control, hint);
}

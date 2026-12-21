export const NS = 'http://www.w3.org/2000/svg';
export type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };
export const num = (n: number) => String(Math.round(n * 1e6) / 1e6);
export const uid = (prefix = 'object') => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
export function parseSvg(source: string): XMLDocument {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg' || doc.documentElement.namespaceURI !== NS) throw new Error('Open a valid SVG document with the SVG namespace.');
  return doc;
}
export function serialize(doc: XMLDocument, root: SVGSVGElement): string {
  const copy = doc.cloneNode(true) as XMLDocument;
  copy.replaceChild(copy.importNode(root, true), copy.documentElement);
  return new XMLSerializer().serializeToString(copy);
}
export function element<K extends keyof SVGElementTagNameMap>(doc: Document, tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const el = doc.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, typeof v === 'number' ? num(v) : v);
  return el;
}
export function viewBox(el: Element): Box | null {
  const values = el.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  return values?.length === 4 && values.every(Number.isFinite) && values[2] > 0 && values[3] > 0 ? { x: values[0], y: values[1], width: values[2], height: values[3] } : null;
}
export function setBox(el: Element, b: Box) { el.setAttribute('viewBox', [b.x, b.y, b.width, b.height].map(num).join(' ')); }
export function frames(root: SVGSVGElement) { return Array.from(root.children).filter((e): e is SVGViewElement => e.localName === 'view' && !!viewBox(e)); }
export function nameOf(el: Element) { return Array.from(el.children).find(e => e.localName === 'title')?.textContent || el.id || el.localName; }
export function setName(el: Element, name: string) {
  let title = Array.from(el.children).find(e => e.localName === 'title');
  if (!title) { title = element(el.ownerDocument, 'title'); el.prepend(title); }
  title.textContent = name;
}
export function addFrame(root: SVGSVGElement, box: Box, name = 'Untitled frame') {
  const frame = element(root.ownerDocument, 'view', { id: uid('frame') }); setBox(frame, box); setName(frame, name); root.append(frame); return frame;
}
export function externalChange(disk: string, base: string, local: string) { return disk === base || disk === local ? 'none' : local === base ? 'reload' : 'conflict'; }
export class History {
  undoEntries: string[] = []; redoEntries: string[] = [];
  private group = ''; private time = 0;
  record(before: string, after: string, group = '') { if (before === after) return; const now=Date.now(); if(!group||group!==this.group||now-this.time>400)this.undoEntries.push(before); this.group=group;this.time=now; if (this.undoEntries.length > 80) this.undoEntries.shift(); this.redoEntries = []; }
  undo(current: string) { this.group=''; const source = this.undoEntries.pop(); if (source === undefined) return null; this.redoEntries.push(current); return source; }
  redo(current: string) { this.group=''; const source = this.redoEntries.pop(); if (source === undefined) return null; this.undoEntries.push(current); return source; }
  clear() { this.group=''; this.undoEntries = []; this.redoEntries = []; }
}
export function unitPx(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const match = value.trim().match(/^([\d.]+)(px|mm|cm|in|pt|pc)?$/); if (!match) return fallback;
  const scale: Record<string, number> = { px: 1, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, pt: 96 / 72, pc: 16 };
  return Number(match[1]) * (scale[match[2] || 'px'] ?? 1) || fallback;
}
export function diagnostics(root: SVGSVGElement): string[] {
  const messages: string[] = [];
  if (root.querySelector('script,[onclick],[onload],foreignObject')) messages.push('Active content is preserved in the file. Scripts and navigation are disabled while editing.');
  if (root.querySelector('animate,animateTransform,animateMotion,set')) messages.push('Animated SVG is preserved. Editing animated geometry may be affected by its animation.');
  if ([...root.querySelectorAll('image,use')].some(e => { const href = e.getAttribute('href') || e.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || ''; return href && !/^(#|data:|https?:)/i.test(href); })) messages.push('Relative linked resources are preserved but need their original folder or an absolute URL to render here.');
  return messages;
}
export function cloneWithNewIds(el: Element, root: Element): Element {
  const clone = el.cloneNode(true) as Element, map = new Map<string, string>();
  for (const node of [clone, ...clone.querySelectorAll('[id]')]) if (node.id) { const old = node.id, id = uid(node.localName); map.set(old, id); node.id = id; }
  for (const node of [clone, ...clone.querySelectorAll('*')]) for (const attr of [...node.attributes]) {
    let value = attr.value;
    for (const [old, id] of map) { value = value.replaceAll(`url(#${old})`, `url(#${id})`); if (value === `#${old}`) value = `#${id}`; }
    if (value !== attr.value) node.setAttributeNS(attr.namespaceURI, attr.name, value);
  }
  if (!clone.id) clone.id = uid(clone.localName);
  // The original document retains external definitions referenced by this copy.
  void root; return clone;
}

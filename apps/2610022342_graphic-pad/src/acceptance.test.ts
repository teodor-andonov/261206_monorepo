import { expect,it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSvg,serialize,frames,viewBox } from './document';
import { exportRoot } from './export';
it('round-trips the rich imported corpus through a localized edit without changing its definitions/styles/nested content',()=>{
  const doc=parseSvg(readFileSync('examples/acceptance/imported.svg','utf8')),root=doc.documentElement as unknown as SVGSVGElement;
  const defs=root.querySelector('defs')!.outerHTML,style=root.querySelector('style')!.outerHTML,nested=root.querySelector('#nested')!.outerHTML;
  const rect=doc.createElementNS(root.namespaceURI,'rect');rect.setAttribute('width','20');rect.setAttribute('height','20');root.append(rect);
  const saved=parseSvg(serialize(doc,root));expect(saved.querySelector('defs')!.outerHTML).toBe(defs);expect(saved.querySelector('style')!.outerHTML).toBe(style);expect(saved.querySelector('#nested')!.outerHTML).toBe(nested);expect(serialize(doc,root)).toContain('preserve this comment');
});
it('keeps all 20 medium-load frames independent and can produce exact outer SVG crops',()=>{
  const doc=parseSvg(readFileSync('examples/acceptance/medium.svg','utf8')),root=doc.documentElement as unknown as SVGSVGElement;
  expect(root.querySelectorAll('rect')).toHaveLength(1000);expect(root.querySelectorAll('image')).toHaveLength(20);expect(frames(root)).toHaveLength(20);
  const before=root.outerHTML;for(const frame of frames(root)){const b=viewBox(frame)!;expect(viewBox(exportRoot(root,b))).toEqual(b);}expect(root.outerHTML).toBe(before);
});

import { expect, it } from 'vitest';
import { parseSvg, viewBox } from './document';
import { exportRoot, pdfBlob, pngBlob, exportDimensions, pdfFontWarnings, normalizePdfPaints,preparePdfImages,preparePdfCrops } from './export';
function root(source:string) { const r=parseSvg(source).documentElement as unknown as SVGSVGElement;Object.defineProperty(r,'viewBox',{value:{baseVal:{x:0,y:0,width:800,height:600}}});return r; }
it('crops through an outer SVG without changing percentage geometry or definitions',()=>{
  const r=root('<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="157.5mm" viewBox="0 0 800 600"><defs><linearGradient id="g"/></defs><rect width="50%" height="50%" fill="url(#g)"/><view viewBox="0 0 400 300"/></svg>');
  const exported=exportRoot(r,{x:100,y:50,width:400,height:300});expect(viewBox(exported)).toEqual({x:100,y:50,width:400,height:300});expect(exported.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 800 600');expect(exported.querySelector('rect')!.getAttribute('width')).toBe('50%');expect(exported.querySelector('#g')).not.toBeNull();expect(exported.querySelector('view')).toBeNull();expect(Number(exported.getAttribute('width'))).toBeCloseTo(396.85,2);expect(r.querySelector('view')).not.toBeNull();
});
it('keeps active content in editable source but excludes it from static exports',()=>{
  const r=root('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect onclick="alert(2)" width="20" height="20"/></svg>');const exported=exportRoot(r);expect(exported.querySelector('script')).toBeNull();expect(exported.querySelector('rect')!.hasAttribute('onclick')).toBe(false);expect(r.querySelector('script')).not.toBeNull();
});
it('refuses unsupported vector PDF effects without rasterizing silently',async()=>{
  const r=root('<svg xmlns="http://www.w3.org/2000/svg"><defs><filter id="f"/></defs><rect filter="url(#f)" width="20" height="20"/></svg>');await expect(pdfBlob([r])).rejects.toThrow('does not yet support');
});
it('preflights scale and linked resources before attempting PNG rendering',async()=>{
  const r=root('<svg xmlns="http://www.w3.org/2000/svg"><image href="relative.png"/></svg>');
  await expect(pngBlob(r,0)).rejects.toThrow('scale');await expect(pngBlob(r,2)).rejects.toThrow('Embed');
});
it('uses physical dimensions for output and discloses custom font substitutions',()=>{
  const r=root('<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm"><text font-family="Custom Display, sans-serif">Text</text><text font-family="Arial">Standard</text></svg>');
  expect(exportDimensions(r).width).toBeCloseTo(793.7008,3);expect(pdfFontWarnings(r)).toEqual(['Custom Display']);
});
it('normalizes HSL on a PDF copy without flattening use inheritance or changing SVG source',()=>{
  const original=root('<svg xmlns="http://www.w3.org/2000/svg"><defs><symbol id="s"><path id="inherited" d="M0 0L10 10"/></symbol></defs><path id="blue" d="M0 0L20 20" stroke="hsl(215 75% 50%)"/><use href="#s" fill="red"/></svg>');
  const before=original.outerHTML,copy=document.importNode(original,true);document.body.append(copy);
  try{normalizePdfPaints(copy);expect(copy.querySelector('#blue')!.getAttribute('stroke')).toMatch(/^rgb\(/);expect(copy.querySelector('#inherited')!.hasAttribute('fill')).toBe(false);expect(copy.querySelector('use')!.getAttribute('fill')).toBe('red');expect(original.outerHTML).toBe(before);}finally{copy.remove();}
});
it('refuses unresolved PDF colour expressions instead of silently dropping artwork',()=>{
  const copy=document.importNode(root('<svg xmlns="http://www.w3.org/2000/svg"><path stroke="var(--paint)"/></svg>'),true);document.body.append(copy);
  try{expect(()=>normalizePdfPaints(copy)).toThrow('contextual colour');}finally{copy.remove();}
});
it('preserves embedded SVG image scale in PDF by supplying its intrinsic viewport on a copy',()=>{
  const payload='<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="20"/></svg>';
  const original=root(`<svg xmlns="http://www.w3.org/2000/svg"><image width="416" height="350" href="data:image/svg+xml,${encodeURIComponent(payload)}"/></svg>`),before=original.outerHTML;
  const copy=document.importNode(original,true);document.body.append(copy);
  try{preparePdfImages(copy);const image=copy.querySelector('image')!;expect(decodeURIComponent(image.getAttribute('href')!.split(',')[1])).toContain('viewBox="0 0 64 64"');expect(image.getAttribute('width')).toBe('416');expect(original.outerHTML).toBe(before);}finally{copy.remove();}
});
it('isolates the PDF crop clip from following text and leaves native source viewports intact',()=>{
  const original=root('<svg xmlns="http://www.w3.org/2000/svg"><svg id="photo" x="20" y="30" width="200" height="100" overflow="hidden"><image y="-50" width="200" height="200" href="data:image/png,a"/></svg><text y="200">Keep this visible</text></svg>'),before=original.outerHTML;
  const copy=document.importNode(original,true);preparePdfCrops(copy);
  expect(copy.querySelector('#photo')!.localName).toBe('g');expect(copy.querySelector('#photo')!.getAttribute('transform')).toContain('translate(20 30)');expect(copy.querySelector('#photo [clip-path] image')!.getAttribute('y')).toBe('-50');expect(copy.querySelector('text')!.parentElement).toBe(copy);expect(original.outerHTML).toBe(before);
});

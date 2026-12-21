import { jsPDF } from 'jspdf';
import { type Box, NS, setBox, unitPx, viewBox, parseSvg } from './document';
import { imageViewport } from './images';
export function exportDimensions(root:SVGSVGElement) {
  for(const key of ['width','height']){const raw=root.getAttribute(key);if(raw&&Number.isFinite(parseFloat(raw))&&parseFloat(raw)<=0)throw new Error('Export dimensions must be finite and positive.');}
  const box=viewBox(root);const width=unitPx(root.getAttribute('width'),box?.width||1000),height=unitPx(root.getAttribute('height'),box?.height||700);
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error('Export dimensions must be finite and positive.');return {width,height};
}
export function linkedResources(root:Element):boolean {
  return [...root.querySelectorAll('image,use')].some(e=>{const h=e.getAttribute('href')||e.getAttributeNS('http://www.w3.org/1999/xlink','href')||'';return !!h&&!h.startsWith('#')&&!h.startsWith('data:');});
}
export function pdfFontWarnings(root:Element):string[] {
  const standard=new Set(['arial','helvetica','times','times new roman','courier','courier new','sans-serif','serif','monospace']);
  const warnings=new Set<string>();for(const node of root.querySelectorAll('text,tspan')){const family=root.ownerDocument.defaultView?.getComputedStyle(node).fontFamily||(node as SVGElement).style.getPropertyValue('font-family')||node.getAttribute('font-family');if(family){const first=family.split(',')[0].trim().replaceAll(/["']/g,'');if(!standard.has(first.toLowerCase()))warnings.add(first);}}
  for(const style of root.querySelectorAll('style')){for(const match of (style.textContent||'').matchAll(/font-family\s*:\s*([^;}]+)/gi)){const first=match[1].split(',')[0].trim().replaceAll(/["']/g,'');if(!standard.has(first.toLowerCase()))warnings.add(first);}}
  return [...warnings];
}
export function download(blob: Blob, name: string) { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
export function exportRoot(root: SVGSVGElement, box?: Box): SVGSVGElement {
  const clone = root.cloneNode(true) as SVGSVGElement;
  // Scripts never contribute to static export. The editable source keeps them intact.
  clone.querySelectorAll('script').forEach(e => e.remove());
  for (const node of [clone, ...clone.querySelectorAll('*')]) for (const attr of [...node.attributes]) if (/^on/i.test(attr.name)) node.removeAttributeNode(attr);
  clone.querySelectorAll('view').forEach(e => e.remove());
  clone.setAttribute('xmlns', NS);
  if (box) {
    const original = viewBox(root)||{x:0,y:0,width:0,height:0};
    const originalWidth = original.width || unitPx(root.getAttribute('width'),1000);
    const originalHeight = original.height || unitPx(root.getAttribute('height'),700);
    const sx = unitPx(root.getAttribute('width'), originalWidth) / originalWidth;
    const sy = unitPx(root.getAttribute('height'), originalHeight) / originalHeight;
    // Crop with an outer viewport, keeping the artwork's original viewBox intact.
    // Percentage geometry must continue to resolve against the original viewport.
    const wrapper = root.ownerDocument.createElementNS(NS, 'svg');
    wrapper.setAttribute('xmlns', NS); setBox(wrapper, box);
    wrapper.setAttribute('width', String(box.width * sx)); wrapper.setAttribute('height', String(box.height * sy));
    const originalBox = original.width > 0 ? {x:original.x,y:original.y,width:original.width,height:original.height} : {x:0,y:0,width:originalWidth,height:originalHeight};
    clone.setAttribute('x',String(originalBox.x)); clone.setAttribute('y',String(originalBox.y));
    clone.setAttribute('width',String(originalBox.width)); clone.setAttribute('height',String(originalBox.height));
    clone.setAttribute('overflow','visible'); wrapper.append(clone); return wrapper;
  }
  return clone;
}
export function svgBlob(root: SVGSVGElement) { return new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' }); }
export async function pngBlob(root: SVGSVGElement, scale = 2) {
  if(!Number.isFinite(scale)||scale<=0)throw new Error('PNG scale must be positive.');
  if(linkedResources(root))throw new Error('Embed linked images/resources before PNG export, or save SVG with its resources.');
  const {width,height}=exportDimensions(root);
  if (width * height * scale * scale > 64000000 || Math.max(width, height) * scale > 16384) throw new Error('This PNG exceeds the first-build image limit. Reduce the export scale or frame size.');
  const url = URL.createObjectURL(svgBlob(root));
  try {
    const image = new Image(); image.src = url; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(height * scale);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('PNG export failed.')), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
export function normalizePdfPaints(root:SVGSVGElement) {
  const view=root.ownerDocument.defaultView;if(!view)throw new Error('Mount SVG before preparing PDF paints.');
  const paints=['fill','stroke','color','stop-color'];
  // Convert authored colour declarations on the disposable PDF copy. Do not
  // flatten inherited paints: <use> instances must retain their own inheritance.
  const probe=root.ownerDocument.createElement('span');root.ownerDocument.body.append(probe);
  const normalize=(value:string)=>{
    if(!/\b(?:hsl|hwb|lab|lch|oklab|oklch|color|var)\(|rgba?\([^,)]*\s/i.test(value))return value;
    if(/\bvar\(|\bfrom\b/.test(value))throw new Error('PDF cannot resolve contextual colour expressions. Use SVG for this artwork.');
    probe.style.color='';probe.style.color=value;const color=view.getComputedStyle(probe).color;
    if(!probe.style.color||!/^rgba?\(/.test(color)||!color.includes(','))throw new Error(`PDF cannot represent this colour (${value}). Use SVG for this artwork.`);
    return color;
  };
  const declaration=(style:CSSStyleDeclaration)=>{for(const key of paints){const value=style.getPropertyValue(key);if(value)style.setProperty(key,normalize(value),style.getPropertyPriority(key));}};
  const rules=(list:CSSRuleList)=>{for(const rule of [...list]){if('style'in rule)declaration((rule as CSSStyleRule).style);if('cssRules'in rule)rules((rule as CSSGroupingRule).cssRules);}};
  try{
    for(const node of [root,...root.querySelectorAll('*')]){
      for(const key of paints){const value=node.getAttribute(key);if(value)node.setAttribute(key,normalize(value));}
      if((node as SVGElement).style)declaration((node as SVGElement).style);
    }
    for(const style of root.querySelectorAll('style')){const sheet=style.sheet;if(sheet){rules(sheet.cssRules);style.textContent=[...sheet.cssRules].map(rule=>rule.cssText).join('\n');}}
  }finally{probe.remove();}
}
export function preparePdfImages(root:SVGSVGElement,depth=0){
  if(depth>16)throw new Error('PDF embedded SVG nesting is too deep. Use SVG for this artwork.');
  for(const image of root.querySelectorAll('image')){
    const href=image.getAttribute('href')||image.getAttributeNS('http://www.w3.org/1999/xlink','href')||'';
    const match=/^data:image\/svg\+xml([^,]*),(.*)$/is.exec(href);if(!match)continue;
    const source=match[1].includes(';base64')?new TextDecoder().decode(Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0))):decodeURIComponent(match[2]);
    const parsed=parseSvg(source),svg=root.ownerDocument.importNode(parsed.documentElement,true) as unknown as SVGSVGElement;
    if(svg.querySelector('filter,foreignObject,mask,pattern,animate,animateMotion,animateTransform,set')||linkedResources(svg))throw new Error('This embedded SVG has unsupported PDF effects or linked resources. Use SVG for this artwork.');
    if(!svg.hasAttribute('viewBox')){
      if(!svg.hasAttribute('width')||!svg.hasAttribute('height')||[svg.getAttribute('width'),svg.getAttribute('height')].some(v=>v!.includes('%')))throw new Error('PDF needs explicit embedded SVG dimensions or a viewBox. Use SVG for this artwork.');
      const {width,height}=exportDimensions(svg);svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    }
    root.ownerDocument.body.append(svg);
    try{
      preparePdfImages(svg,depth+1);normalizePdfPaints(svg);
      image.setAttribute('href',`data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(exportRoot(svg)))}`);image.removeAttributeNS('http://www.w3.org/1999/xlink','href');
    }finally{svg.remove();}
  }
}
export function preparePdfCrops(root:SVGSVGElement){
  let index=0;
  for(const node of [...root.querySelectorAll('svg')]){
    const viewport=imageViewport(node);if(!viewport)continue;
    if(viewport.hasAttribute('class')||viewport.hasAttribute('style')||root.querySelector('style')||[...root.querySelectorAll('use')].some(use=>(use.getAttribute('href')||use.getAttributeNS('http://www.w3.org/1999/xlink','href'))===`#${viewport.id}`))throw new Error('PDF cannot safely convert this styled or referenced image viewport. Use SVG for this artwork.');
    const [x,y,width,height]=['x','y','width','height'].map(key=>Number(viewport.getAttribute(key)||0));
    if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)throw new Error('PDF needs resolved image crop dimensions. Use SVG for this artwork.');
    let id:string;do{id=`pdf-crop-${++index}`;}while(root.querySelector(`[id="${id}"]`));
    const make=(tag:string)=>root.ownerDocument.createElementNS(NS,tag);
    const group=make('g'),content=make('g'),clip=make('clipPath'),rect=make('rect'),defs=make('defs');
    for(const attr of [...viewport.attributes])if(!['x','y','width','height','overflow','transform','xmlns'].includes(attr.name))group.setAttributeNS(attr.namespaceURI,attr.name,attr.value);
    group.setAttribute('transform',`${viewport.getAttribute('transform')||''} translate(${x} ${y})`);
    clip.setAttribute('id',id);clip.setAttribute('clipPathUnits','userSpaceOnUse');rect.setAttribute('width',String(width));rect.setAttribute('height',String(height));clip.append(rect);defs.append(clip);
    content.setAttribute('clip-path',`url(#${id})`);content.append(...viewport.childNodes);group.append(defs,content);viewport.replaceWith(group);
  }
}
export async function pdfBlob(roots: SVGSVGElement[]): Promise<Blob> {
  if (!roots.length) throw new Error('Create a frame or export the document.');
  for (const root of roots) {
    if (root.querySelector('filter,foreignObject,mask,pattern,animate,animateMotion,animateTransform,set')) throw new Error('Vector PDF export does not yet support filters, masks, patterns, HTML, or animation. Use SVG for this artwork.');
    if (linkedResources(root)) throw new Error('Embed linked resources before PDF export. The source file remains unchanged.');
  }
  let pdf: jsPDF | undefined;
  await import('svg2pdf.js');
  for (const root of roots) {
    const dimensions=exportDimensions(root),w=dimensions.width*72/96,h=dimensions.height*72/96;
    if (Math.max(w, h) > 14400) throw new Error('PDF dimensions exceed the supported page size.');
    if (!pdf) pdf = new jsPDF({ unit: 'pt', format: [w, h], orientation: w > h ? 'landscape' : 'portrait', compress: true });
    else pdf.addPage([w, h], w > h ? 'landscape' : 'portrait');
    const host = document.createElement('iframe'); host.sandbox.add('allow-same-origin');
    host.style.cssText = 'position:fixed;left:-100000px;top:0;width:1600px;height:1200px;border:0;';
    const ready = new Promise<void>(resolve => host.onload = () => resolve());
    host.srcdoc = '<!doctype html><meta http-equiv="Content-Security-Policy" content="script-src &#39;none&#39;; object-src &#39;none&#39;; frame-src &#39;none&#39;"><body></body>';
    document.body.append(host); await ready;
    const mounted = host.contentDocument!.importNode(root,true) as SVGSVGElement;host.contentDocument!.body.append(mounted);
    try { preparePdfImages(mounted);preparePdfCrops(mounted);normalizePdfPaints(mounted);await pdf.svg(mounted, { x: 0, y: 0, width: w, height: h }); } finally { host.remove(); }
  }
  return pdf!.output('blob');
}

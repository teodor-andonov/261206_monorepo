import { element, num } from './document';
const allowed = new Set(['x','y','dx','dy']);
export function simpleText(node: Element): boolean {
  const mixed=[...node.children].some(e=>e.localName==='tspan')&&[...node.childNodes].some(e=>e.nodeType===3&&!!e.textContent?.trim());
  return !mixed&&!node.querySelector('textPath,a') && [...node.querySelectorAll('tspan')].every(e => ![...e.attributes].some(a => !allowed.has(a.name))&&[...e.children].every(c=>c.localName==='tspan')) && [...node.children].every(e => ['tspan','title','desc','metadata'].includes(e.localName));
}
export function wrappedText(node: Element): boolean {
  const paragraphs = [...node.children].filter(n => n.localName === 'tspan');
  return simpleText(node) && paragraphs.length > 0 && paragraphs.every(p => p.children.length > 0 && [...p.children].every(c => c.localName === 'tspan'));
}
export function readText(node: Element): string {
  const spans=[...node.children].filter(n=>n.localName==='tspan');
  if(spans.length) return spans.map(p=>p.textContent||'').join('\n');
  return [...node.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent||'').join('');
}
// Keep every character: visual line splitting must not rewrite the authored text.
export function wrapLines(value: string, width: number, measure: (value: string)=>number): string[] {
  if(!Number.isFinite(width)||width<=0)throw new Error('Text frame width must be positive.');
  const lines: string[]=[];let line='';
  for(const token of value.match(/\S+\s*|\s+/gu)||['']){
    if(line&&measure(line+token)>width){lines.push(line);line='';}
    for(const char of Array.from(token)) { if(line&&measure(line+char)>width){lines.push(line);line='';}line+=char; }
  }
  lines.push(line);return lines;
}
export function lineHeight(node: Element, fontSize: number): number {
  const next=node.querySelector('tspan[dy]:not([dy="0"])')?.getAttribute('dy');
  if(next){const n=parseFloat(next);if(Number.isFinite(n)&&n>0)return next.endsWith('em')?n:n/fontSize;}
  return 1.3;
}
export function writeText(node: Element, value: string, options?: { width:number; size:number; spacing:number; align:string; measure:(value:string)=>number }) {
  if(!simpleText(node))throw new Error('Styled or path text requires SVG source editing to preserve its structure.');
  const records=[...node.children].filter(n=>['title','desc','metadata'].includes(n.localName));node.replaceChildren(...records);
  const x=Number(node.getAttribute('x')||0);let first=true;
  value.split('\n').forEach(paragraph=>{
    if(options){const group=element(node.ownerDocument,'tspan');
      for(const line of wrapLines(paragraph,options.width,options.measure)){
        const anchor=options.align==='middle'?options.width/2:options.align==='end'?options.width:0;
        const span=element(node.ownerDocument,'tspan',{x:anchor,dy:first?0:num(options.size*options.spacing)});span.textContent=line;group.append(span);first=false;
      }node.append(group);
    }else{const span=element(node.ownerDocument,'tspan',{x,dy:first?'0':'1.3em'});span.textContent=paragraph;node.append(span);first=false;}
  });
  node.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
}

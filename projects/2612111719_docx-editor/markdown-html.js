// Restricted ordinary HTML in Markdown. Parse only in inert template content.
import {DOMParser as PMParser} from 'prosemirror-model';
import {schema,serializeContent} from './editor.js';
import {dataToBytes,fileImage,imageTypes,imageAttrs,languageName} from './images.js';
import {safeHref} from './links.js';
const tags=new Set('p h1 h2 h3 h4 h5 h6 strong b em i s strike del u mark sup sub code pre br hr a blockquote ul ol li table tbody thead tfoot tr th td colgroup col figure figcaption img'.split(' '));
const attrs={A:['href','rel'],OL:['start'],UL:['data-task-list'],LI:['data-checked'],PRE:['data-language'],CODE:['class'],FIGURE:['data-image','data-align','style','align'],IMG:['src','width','height','alt','draggable','style','align'],TH:['colspan','rowspan','data-colwidth','width','style'],TD:['colspan','rowspan','data-colwidth','width','style'],COL:['width','style','span']};
const align=v=>['left','center','right'].includes(v)?v:null;
const positive=v=>/^\d+$/.test(v||'')&&Number(v)>0&&Number(v)<=12000?Number(v):null;
const widthValue=v=>positive(String(v||'').trim().replace(/px$/i,''));
function cssValue(el,prop){const s=el.getAttribute('style')||'';if(!s.trim())return null;const m=s.match(/^\s*([a-z-]+)\s*:\s*([^;]+)\s*;?\s*$/i);if(!m||m[1].toLowerCase()!==prop)throw Error('Unsupported HTML style: '+s.slice(0,80));return m[2].trim()}
function validate(root){
 const walk=document.createTreeWalker(root,NodeFilter.SHOW_ALL);
 for(let el=walk.nextNode();el;el=walk.nextNode()){
  if(el.nodeType===Node.TEXT_NODE)continue;
  if(el.nodeType!==Node.ELEMENT_NODE||!tags.has(el.localName)||el.namespaceURI!=='http://www.w3.org/1999/xhtml')throw Error('Unsupported HTML element or comment: '+(el.localName||el.nodeName));
  for(const attr of el.attributes)if(!(attrs[el.tagName]||[]).includes(attr.name))throw Error('Unsupported HTML attribute: '+attr.name);
  if(el.tagName==='A'&&!safeHref(el.getAttribute('href')))throw Error('Unsupported HTML link target.');
  if(el.tagName==='IMG'&&!dataToBytes(el.getAttribute('src')))throw Error('Unresolved or invalid HTML image; no image fetched.');
  if(el.tagName==='CODE'&&el.hasAttribute('class')&&!/^language-[a-z0-9_+#.-]{1,40}$/i.test(el.className))throw Error('Unsupported code class.');
  if(el.tagName==='PRE'&&el.hasAttribute('data-language')&&languageName(el.getAttribute('data-language'))!==el.getAttribute('data-language'))throw Error('Unsupported code language metadata.');
  if(el.hasAttribute('style')){const prop=el.tagName==='FIGURE'?'text-align':el.tagName==='IMG'?'width':'width',v=cssValue(el,prop);if(v!==null&&!(prop==='text-align'?align(v):widthValue(v)))throw Error('Unsupported HTML style value.')}
  for(const k of ['width','height','colspan','rowspan','span','start'])if(el.hasAttribute(k)&&!(k==='width'?widthValue(el.getAttribute(k)):positive(el.getAttribute(k))))throw Error('Unsupported HTML '+k+' value.');
  if(el.hasAttribute('data-colwidth')&&!/^\d+(,\d+)*$/.test(el.getAttribute('data-colwidth')))throw Error('Invalid table column widths.');
  for(const k of ['data-align','align'])if(el.hasAttribute(k)&&!align(el.getAttribute(k)))throw Error('Unsupported image alignment.');
 }
}
function template(raw){const t=document.createElement('template');t.innerHTML=raw;validate(t.content);return t.content}
function parse(root,full=false){return PMParser.fromSchema(schema).parse(root,{preserveWhitespace:full?'full':true})}
export function htmlInline(raw){
 const root=template(raw);
 if([...root.querySelectorAll('*')].some(el=>!['A','B','STRONG','EM','I','S','STRIKE','DEL','U','MARK','SUP','SUB','CODE','BR'].includes(el.tagName)))throw Error('Unsupported inline HTML structure.');
 const p=document.createElement('p');p.append(root);const div=document.createElement('div');div.append(p);return parse(div,true).firstChild.content.content;
}
export async function htmlBlocks(raw){
 const root=template(raw);
 // Images are block atoms, not inline decorations. Only supported standalone shapes.
 for(const img of [...root.querySelectorAll('img')]){
  let fig=img.parentElement?.tagName==='FIGURE'?img.parentElement:null;
  if(!fig){
   if(img.parentNode!==root)throw Error('Inline HTML images are not represented.');
   fig=img.ownerDocument.createElement('figure');img.replaceWith(fig);fig.append(img);
  }
  if([...fig.children].filter(x=>x.tagName==='IMG').length!==1||[...fig.children].some(x=>!['IMG','FIGCAPTION'].includes(x.tagName))||fig.querySelector('figcaption *'))throw Error('Unsupported figure content.');
  const src=img.getAttribute('src'),data=dataToBytes(src);
  const decoded=await fileImage(new File([data.bytes],'image.'+imageTypes[data.mime],{type:data.mime}));
  const width=widthValue(img.getAttribute('width'))||widthValue(cssValue(img,'width'))||decoded.width;
  const height=positive(img.getAttribute('height'))||Math.max(1,Math.round(width*decoded.height/decoded.width));
  const caption=fig.querySelector('figcaption')?.textContent||'',alt=img.getAttribute('alt')||'';
  if(alt.length>1000||caption.length>2000||height>12000)throw Error('Image metadata exceeds editor limits.');
  const a=imageAttrs(src,width,height,alt,caption,fig.getAttribute('data-align')||cssValue(fig,'text-align')||fig.getAttribute('align')||img.getAttribute('align')||'center');
  fig.setAttribute('data-image','');fig.setAttribute('data-align',a.align);img.setAttribute('width',a.width);img.setAttribute('height',a.height);
 }
 for(const table of root.querySelectorAll('table')){
  const cols=[...table.querySelectorAll(':scope > colgroup > col')].flatMap(c=>Array(Number(c.getAttribute('span')||1)).fill(widthValue(c.getAttribute('width'))||widthValue(cssValue(c,'width'))||0));
  for(const row of table.rows){let i=0;for(const cell of row.cells){
   const span=cell.colSpan,explicit=widthValue(cell.getAttribute('width'))||widthValue(cssValue(cell,'width'));
   if(!cell.hasAttribute('data-colwidth')){const ws=explicit&&span===1?[explicit]:cols.slice(i,i+span);if(ws.length===span&&ws.some(Boolean))cell.setAttribute('data-colwidth',ws.join(','))}
   i+=span;
  }}
  table.querySelectorAll(':scope > colgroup').forEach(c=>c.remove());
 }
 // Strip indentation between structural elements, not whitespace within text blocks.
 for(const el of [root,...root.querySelectorAll('table,tbody,thead,tfoot,tr,ul,ol,blockquote,figure')])for(const n of [...el.childNodes])if(n.nodeType===3&&!n.textContent.trim())n.remove();
 const doc=parse(root,true);doc.check();return doc.content.content;
}
export function blockHTML(node,imageHref){
 const box=serializeContent(schema.nodes.doc.create(null,[node]));
 for(const img of box.querySelectorAll('img')){
  const fig=img.closest('figure');fig.style.textAlign=fig.getAttribute('data-align')||'center';img.removeAttribute('draggable');
  img.setAttribute('src',imageHref(img.getAttribute('src')));
 }
 for(const cell of box.querySelectorAll('td[data-colwidth],th[data-colwidth]')){
  const w=cell.getAttribute('data-colwidth').split(',').map(Number);
  if(w.length===1&&w[0]>0){cell.style.width=w[0]+'px';cell.removeAttribute('data-colwidth')}
 }
 // Keep an HTML block on one source line even with multiline code/captions.
 return box.innerHTML.replace(/\r/g,'&#13;').replace(/\n/g,'&#10;');
}

import {serializeContent} from './editor.js';
import {dataToBytes} from './images.js';
export const publicationCSS=".publication{display:block;box-sizing:border-box;width:auto;margin:0;padding:0;font:12.5pt/1.5 Calibri,system-ui,sans-serif;letter-spacing:normal;color:#242424;background:white;overflow:visible;overflow-wrap:anywhere;print-color-adjust:exact;-webkit-print-color-adjust:exact}\n .publication p{margin:0 0 9pt;orphans:3;widows:3}\n .publication :is(h1,h2,h3,h4,h5,h6){color:#242424;font-weight:650;letter-spacing:-.025em;line-height:1.3;margin:20pt 0 6pt;break-after:avoid;page-break-after:avoid;orphans:2;widows:2}\n .publication h1{font-size:24pt}.publication h2{font-size:19pt}.publication h3{font-size:16pt}.publication h4{font-size:14pt}.publication h5{font-size:13pt}.publication h6{font-size:12.5pt}\n .publication> :first-child{margin-top:0}\n .publication ul,.publication ol{padding-left:22pt;margin:0 0 9pt}\n .publication li>p{margin:0 0 3pt}.publication li>ul,.publication li>ol{margin:3pt 0}\n .publication ul[data-task-list]>li>p:first-child::before{content:'[ ] ';font-family:monospace}\n .publication ul[data-task-list]>li[data-checked=true]>p:first-child::before{content:'[x] '}\n .publication blockquote{margin:0 0 9pt 0;padding-left:14pt;border-left:2pt solid #aaa;color:#333}\n .publication a{color:#111;text-decoration:underline}\n .publication mark{color:#111;background:#fff29a}\n .publication hr{border:0;border-top:1pt solid #aaa;margin:12pt 0}\n .publication code{font-family:Consolas,'Liberation Mono',monospace;font-size:.9em}\n .publication pre{white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;background:#f5f5f5;padding:8pt;margin:0 0 9pt;font:10pt/1.45 Consolas,'Liberation Mono',monospace}\n .publication pre code{font:inherit}\n .publication figure{margin:9pt 0;break-inside:avoid;page-break-inside:avoid;text-align:center}\n .publication figure[data-align=left]{text-align:left}.publication figure[data-align=right]{text-align:right}\n .publication img{display:inline-block;max-width:100%;height:auto;object-fit:contain;vertical-align:top}\n .publication figcaption{font-size:10pt;line-height:1.4;color:#444;margin-top:4pt;white-space:pre-wrap}\n .publication table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 9pt;font-size:11pt;overflow-wrap:anywhere}\n .publication thead{display:table-header-group}.publication tr{break-inside:avoid;page-break-inside:avoid}\n .publication th,.publication td{border:.6pt solid #ddd;padding:6pt;vertical-align:top;text-align:left;min-width:0}\n .publication th{background:#f5f5f5;font-weight:600}\n .publication :is(td,th)> :last-child{margin-bottom:0}\n.publication,.publication *{box-sizing:border-box}\n.publication p,.publication h1,.publication h2,.publication h3,.publication h4,.publication h5,.publication h6{white-space:pre-wrap}\n.publication ul,.publication ol{list-style:none}\n.publication li{position:relative}\n.publication .publication-marker{position:absolute;right:calc(100% + 6pt);top:0;white-space:nowrap;text-align:right;font:inherit}\n.publication ul[data-task-list]>li>p:first-child::before,.publication ul[data-task-list]>li[data-checked=true]>p:first-child::before{content:none}\n.publication td,.publication th{overflow-wrap:anywhere}\n.publication table table{margin:0}\n.publication figure{max-width:100%}\n.publication img{max-width:100%;height:auto;border-radius:8px}\n.publication-page{width:210mm;padding:20mm;margin:0 auto}\n";
export const publicationWidth=Math.ceil(210*96/25.4);
export function publicationDOM(doc){
 const content=serializeContent(doc);content.className='publication';
 for(const list of content.querySelectorAll('ul,ol')){
  const ordered=list.tagName==='OL',task=list.hasAttribute('data-task-list'),start=Number(list.getAttribute('start'))||1;
  [...list.children].filter(n=>n.tagName==='LI').forEach((li,i)=>{
   const marker=document.createElement('span');marker.className='publication-marker';marker.textContent=task?(li.getAttribute('data-checked')==='true'?'[x]':'[ ]'):ordered?(start+i)+'.':'•';li.prepend(marker);
  });
 }
 for(const table of content.querySelectorAll('table')){
  const rows=[...table.rows],first=rows[0];
  if(first&&first.children.length&&[...first.children].every(c=>c.tagName==='TH'&&Number(c.getAttribute('rowspan')||1)===1)){
   const head=document.createElement('thead');head.append(first);table.insertBefore(head,table.querySelector('tbody'));
  }
  // Keep explicit widths proportional within the publication content width.
  const widths=[],occupied=[];let cols=0;
  for(const row of rows){let col=0;for(const cell of row.cells){
   while(occupied[col]>0)col++;
   const span=cell.colSpan,ws=(cell.getAttribute('data-colwidth')||'').split(',').map(Number);
   for(let j=0;j<span;j++){if(ws[j]>0)widths[col+j]=ws[j];occupied[col+j]=cell.rowSpan}
   col+=span;cols=Math.max(cols,col);
  }for(let i=0;i<occupied.length;i++)occupied[i]=Math.max(0,occupied[i]-1)}
  if(widths.some(x=>x>0)){
   const values=Array.from({length:cols},(_,i)=>widths[i]||96),total=values.reduce((s,x)=>s+x,0),group=document.createElement('colgroup');
   for(const w of values){const c=document.createElement('col');c.style.width=(w/total*100)+'%';group.append(c)}table.prepend(group);
  }
 }
 for(const img of content.querySelectorAll('img'))if(!dataToBytes(img.getAttribute('src')))throw Error('Publication contains an invalid image.');
 return content;
}
export function installPublicationStyle(){
 if(document.getElementById('publicationStyle'))return;
 const style=document.createElement('style');style.id='publicationStyle';style.textContent=publicationCSS;document.head.append(style);
}
const previewCSS="\n.publication .image-preview-trigger{border:0;padding:0;margin:0;display:inline-block;max-width:100%;vertical-align:top;background:none;cursor:zoom-in}\n.publication .image-preview-trigger:focus-visible{outline:2px solid #555;outline-offset:3px}\n.publication-preview{display:none;box-sizing:border-box;position:fixed;inset:0;margin:auto;max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px);width:max-content;overflow:auto;border:0;border-radius:14px;background:white;color:#111;padding:44px 16px 16px;text-align:center;font:13px/1.5 system-ui,sans-serif;box-shadow:0 8px 48px #0005}\n.publication-preview:popover-open{display:block}\n.publication-preview::backdrop{background:rgba(0,0,0,.72)}\n.publication-preview img{display:block;max-width:calc(100vw - 64px);max-height:calc(100dvh - 132px);width:auto;height:auto;object-fit:contain;border-radius:8px;margin:auto;cursor:zoom-out}\n.publication-preview button{border:0;background:none;color:inherit;cursor:pointer;padding:0}\n.publication-preview .preview-close{position:absolute;right:8px;top:6px;font-size:25px;line-height:1;min-width:34px;min-height:34px}\n.publication-preview p{margin:10px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}\n@media print{.publication-preview{display:none!important}.publication .image-preview-trigger{display:inline-block}}\n";
function addHTMLPreviews(body){
 const previews=document.createElement('div');
 for(const [i,img] of [...body.querySelectorAll('figure img')].entries()){
  const id='image-preview-'+(i+1),trigger=document.createElement('button');
  trigger.type='button';trigger.className='image-preview-trigger';trigger.setAttribute('popovertarget',id);trigger.setAttribute('aria-label','Preview '+(img.alt||'image'));
  img.replaceWith(trigger);trigger.append(img);
  const panel=document.createElement('div');panel.id=id;panel.className='publication-preview';panel.setAttribute('popover','auto');panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Image preview');
  const close=document.createElement('button');close.type='button';close.className='preview-close';close.textContent='×';close.setAttribute('aria-label','Close image preview');close.setAttribute('popovertarget',id);close.setAttribute('popovertargetaction','hide');
  const imageClose=document.createElement('button');imageClose.type='button';imageClose.setAttribute('aria-label','Close image preview');imageClose.setAttribute('popovertarget',id);imageClose.setAttribute('popovertargetaction','hide');
  const full=img.cloneNode();full.removeAttribute('width');full.removeAttribute('height');imageClose.append(full);
  panel.append(close,imageClose);
  const caption=trigger.closest('figure')?.querySelector('figcaption')?.textContent;
  if(caption){const p=document.createElement('p');p.textContent=caption;panel.append(p)}
  previews.append(panel);
 }
 return previews.innerHTML;
}
const outlineCSS="\n.html-layout{max-width:1160px;margin:auto;display:grid;grid-template-columns:minmax(150px,200px) minmax(0,794px);gap:28px;justify-content:center;padding:0 20px}\n.html-layout .publication-page{width:100%;max-width:210mm;margin:0}\n.html-outline{position:sticky;top:24px;align-self:start;margin-top:20mm;max-height:calc(100vh - 48px);overflow:auto;font:13px/1.5 system-ui,sans-serif;color:#555}\n.html-outline summary{cursor:pointer;font-size:11px;text-transform:uppercase;letter-spacing:.08em;margin:0 0 12px}\n.html-outline a{display:block;color:inherit;text-decoration:none;padding:5px 8px;border-radius:5px;overflow-wrap:anywhere}\n.html-outline a:hover,.html-outline a:focus-visible{background:#f2f2f2;color:#111}\n.publication :is(h1,h2,h3,h4,h5,h6){scroll-margin-top:24px}\n@media screen and (max-width:900px){.html-layout{display:block;padding:0}.html-outline{position:static;margin:20px auto 0;max-width:calc(100% - 40px);max-height:35vh}.html-layout .publication-page{margin:auto}}\n@media print{.html-outline{display:none!important}.html-layout{display:block;padding:0;margin:0;max-width:none}.html-layout .publication-page{max-width:none;width:auto;padding:0}}\n";
function htmlLayout(body){
 const headings=[...body.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(h=>h.textContent.trim());
 if(!headings.length)return body.outerHTML;
 const layout=document.createElement('div');layout.className='html-layout';
 const aside=document.createElement('aside');aside.className='html-outline';
 const details=document.createElement('details');details.open=true;
 const summary=document.createElement('summary');summary.textContent='Contents';
 const nav=document.createElement('nav');nav.setAttribute('aria-label','Document contents');
 headings.forEach((h,i)=>{h.id='heading-'+(i+1);const a=document.createElement('a');a.href='#'+h.id;a.textContent=h.textContent;a.style.paddingLeft=(8+(Number(h.tagName[1])-1)*10)+'px';nav.append(a)});
 details.append(summary,nav);aside.append(details);layout.append(aside,body);return layout.outerHTML;
}
export function publicationHTML(doc,name='Document',{previews=true,outline=previews}={}){
 const body=publicationDOM(doc);body.classList.add('publication-page');
 const title=document.createElement('title');title.textContent=name;
 const overlays=previews?addHTMLPreviews(body):'',content=outline?htmlLayout(body):body.outerHTML;
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'">'+title.outerHTML+'<style>html,body{margin:0;background:white;color:#111}'+publicationCSS+(previews?previewCSS:'')+(outline?outlineCSS:'')+'@media screen and (max-width:794px){.publication-page{width:100%;padding:clamp(16px,5vw,96px)}}@page{size:A4;margin:20mm}@media print{.publication-page{width:auto;padding:0}.publication img{max-height:225mm}}</style></head><body>' +content+overlays+'</body></html>';
}
export async function measurePublication(doc,fn){
 const frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-same-origin');frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;
 frame.style.cssText='position:fixed;left:-100000px;top:0;width:'+publicationWidth+'px;height:1024px;border:0;visibility:hidden;pointer-events:none';
 // Disable responsive rules for the measured continuous A4-width layout.
 frame.srcdoc=publicationHTML(doc,'Document',{previews:false}).replace('@media screen and (max-width:794px)','@media screen and (max-width:1px)');
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Publication layout did not load.')),10000);frame.onload=()=>{clearTimeout(timer);resolve()};document.body.append(frame)});
  const root=frame.contentDocument.querySelector('.publication');
  if(!root)throw Error('Publication layout unavailable.');
  await frame.contentDocument.fonts.ready;
  await Promise.all([...root.querySelectorAll('img')].map(img=>img.decode()));
  return await fn(root,frame.contentWindow);
 }finally{frame.remove()}
}

import {marked} from 'marked';
import {schema} from './editor.js';
import {safeHref} from './links.js';
import {dataToBytes,fileImage,imageTypes,languageName} from './images.js';
import {zip} from './zip.js';
import {htmlInline,htmlBlocks,blockHTML} from './markdown-html.js';
const N=schema.nodes,M=schema.marks;
const kids=n=>Array.from({length:n.childCount},(_,i)=>n.child(i));
const txt=(s,marks=[])=>s?schema.text(s,marks):null;
const para=(nodes=[])=>N.paragraph.create(null,nodes.filter(Boolean));
function entities(s){const box=document.createElement('textarea');box.innerHTML=String(s||'').replace(/</g,'&lt;');return box.value}
function inline(tokens,w,marks=[]){
 // Marked renders inline markup as HTML, but only our inert, validated subset is parsed.
 if((tokens||[]).some(t=>t.type==='html'||t.tokens?.some(x=>x.type==='html'))){
  try{return htmlInline(marked.Parser.parseInline(tokens)).map(n=>n.isText?n.mark(marks.reduce((set,m)=>m.addToSet(set),n.marks)):n)}
  catch(e){w.add(e.message);return [txt(tokens.map(t=>t.raw||t.text||'').join(''),marks)].filter(Boolean)}
 }
 const out=[],add=(s,ms=marks)=>{if(s)out.push(schema.text(s,ms))};
 for(const t of tokens||[]){
  const inner=k=>out.push(...inline(t.tokens,w,M[k].create().addToSet(marks)));
  switch(t.type){
   case 'strong':inner('strong');break;
   case 'em':inner('em');break;
   case 'del':inner('strike');break;
   case 'codespan':add(t.text,M.code.create().addToSet(marks));break;
   case 'br':out.push(N.hard_break.create());break;
   case 'link':{const href=safeHref(entities(t.href));if(t.title)w.add('Link titles are not represented.');
    if(!href){w.add('Unsupported link target kept as text.');add(t.raw);break}
    out.push(...inline(t.tokens||[{type:'text',text:t.text}],w,M.link.create({href}).addToSet(marks)));break}
   case 'text':if(t.tokens)out.push(...inline(t.tokens,w,marks));else add(entities(t.text));break;
   case 'escape':add(entities(t.text));break;
   default:w.add(t.type==='html'?'Raw HTML is kept as inert text.':t.type==='image'?'Inline or unresolved images are kept as Markdown text.':'Unsupported inline syntax is kept as text.');add(t.raw||t.text||'');
  }
 }return out;
}
async function embedded(t,w){
 const data=dataToBytes(entities(t.href));
 if(data)try{const a=await fileImage(new File([data.bytes],'image.'+imageTypes[data.mime],{type:data.mime}));return N.image_block.create({...a,alt:entities(t.text).replace(/\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/g,'$1'),caption:entities(t.title||'')})}catch{}
 w.add('Relative, external or invalid images are kept as text; no image is fetched.');return para([txt(t.raw)]);
}
async function blocks(tokens,w){
 const out=[];
 for(const t of tokens||[]){
  switch(t.type){
   case 'space':case 'def':break;
   case 'html':try{out.push(...await htmlBlocks(t.raw))}catch(e){w.add(e.message);out.push(para([txt(t.raw.trimEnd())]))}break;
   case 'heading':out.push(N.heading.create({level:t.depth},inline(t.tokens,w)));break;
   case 'paragraph':case 'text':{const ts=t.tokens||[{type:'text',text:t.text}],nonempty=ts.filter(x=>x.type!=='text'||x.text.trim());
    out.push(nonempty.length===1&&nonempty[0].type==='image'?await embedded(nonempty[0],w):para(inline(ts,w)));break}
   case 'code':out.push(N.code_block.create({language:languageName(t.lang)},txt(t.text)));if(t.lang&&languageName(t.lang)!==t.lang)w.add('Code language metadata normalised.');break;
   case 'hr':out.push(N.horizontal_rule.create());break;
   case 'blockquote':{const c=await blocks(t.tokens,w);out.push(N.blockquote.create(null,c.length?c:[para()]));break}
   case 'list':{let type=null,items=[],start=Number(t.start)||1;const flush=()=>{if(items.length)out.push(type.create(type===N.ordered_list?{order:start}:null,items));items=[]};
    for(let i=0;i<t.items.length;i++){const item=t.items[i],kind=item.task?N.task_list:t.ordered?N.ordered_list:N.bullet_list;
     if(kind!==type){flush();type=kind;start=(Number(t.start)||1)+i}if(item.task&&t.ordered)w.add('Numbered tasks become a checklist.');
     const c=await blocks(item.tokens,w);if(!c.length||c[0].type!==N.paragraph)c.unshift(para());items.push(N.list_item.create({checked:!!item.checked},c))}
    flush();break}
   case 'table':{if(t.align?.some(Boolean))w.add('Table alignment is not represented.');
    const row=(cells,kind)=>N.table_row.create(null,cells.map(c=>kind.createAndFill(null,para(inline(c.tokens,w)))));
    out.push(N.table.create(null,[row(t.header,N.table_header),...t.rows.map(r=>row(r,N.table_cell))]));break}
   default:w.add(t.type==='html'?'Raw HTML is kept as inert text.':'Unsupported Markdown syntax is kept as text.');out.push(para([txt((t.raw||t.text||'').trimEnd())]));
  }
 }return out;
}
export async function readMarkdown(text){
 if(typeof text!=='string'||text.length>100*1024*1024)throw Error('Markdown exceeds 100 MB limit.');
 const w=new Set(),tokens=marked.lexer(text,{gfm:true,breaks:false});
 // Reference definitions are syntactic indirection; used links are already resolved by Marked.
 const nodes=await blocks(tokens,w);
 const doc=N.doc.createAndFill(null,nodes.length?nodes:[para()]);if(!doc)throw Error('Markdown cannot be represented.');doc.check();return {doc,warnings:[...w]};
}
function escapeText(s,strict=false){
 const value=s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
 return strict?value.replace(/([\\*_~\x60\[\]#!|>+\-.])/g,'\\$1'):value.replace(/([\\*_~\x60\[\]])/g,'\\$1');
}
function ticks(s,min=1){return '\x60'.repeat(Math.max(min,...Array.from(s.matchAll(/\x60+/g),m=>m[0].length+1)))}
function inlineOut(node,w,strict=false){
 return kids(node).map(n=>{
  if(n.type===N.hard_break)return '  \n';
  if(!n.isText){w.add('Unsupported inline content exported as text.');return escapeText(n.textContent,strict)}
  const raw=n.text,marks=n.marks,code=marks.some(m=>m.type===M.code),leading=raw.match(/^\s*/)[0],trailing=raw.slice(leading.length).match(/\s*$/)[0],core=raw.slice(leading.length,raw.length-trailing.length);
  if(!core&&!code)return raw;
  let s=escapeText(core,strict);
  if(code){const fence=ticks(raw),pad=/^[\x60 ]|[\x60 ]$/.test(raw)?' ':'';s=fence+pad+raw+pad+fence}
  for(const m of marks.filter(m=>m.type!==M.code&&m.type!==M.link).reverse()){
   if(m.type===M.strong)s='**'+s+'**';else if(m.type===M.em)s='*'+s+'*';else if(m.type===M.strike)s='~~'+s+'~~';else if(['underline','highlight','superscript','subscript'].includes(m.type.name)){const tag={underline:'u',highlight:'mark',superscript:'sup',subscript:'sub'}[m.type.name];s='<'+tag+'>'+s+'</'+tag+'>'}else w.add('Unsupported inline mark: '+m.type.name);
  }
  const link=marks.find(m=>m.type===M.link);if(link)s='['+s+'](<'+link.attrs.href.replace(/>/g,'%3E').replace(/</g,'%3C')+'>)';
  return code?s:leading+s+trailing;
 }).join('');
}
function documentText(doc,mode,w,assets,htmlNodes=new Set(),strictNodes=new Set()){
 const assetRefs=new Map();
 let imageIndex=0;
 const imageHref=src=>{if(mode!=='assets')return src;if(assetRefs.has(src))return assetRefs.get(src);const data=dataToBytes(src);if(!data)throw Error('Invalid embedded image.');const href='assets/image-'+String(++imageIndex).padStart(3,'0')+'.'+imageTypes[data.mime];assets[href]=data.bytes;assetRefs.set(src,href);return href};
 const write=(n,listMarker=null,inheritedStrict=false)=>{
  const strict=inheritedStrict||strictNodes.has(n);
  if(htmlNodes.has(n))return blockHTML(n,imageHref);
  switch(n.type.name){
   case 'paragraph':return inlineOut(n,w,strict).replace(/(^|\n)([ \t]*)(\d{1,9})([.)])(?=[ \t])/g,'$1$2$3\\$4').replace(/(^|\n)([ \t]*)([-+>#])(?=[ \t]|$)/g,'$1$2\\$3');
   case 'heading':return '#'.repeat(n.attrs.level)+' '+inlineOut(n,w,strict);
   case 'horizontal_rule':return '---';
   case 'code_block':{const f=ticks(n.textContent,3);return f+languageName(n.attrs.language)+'\n'+n.textContent+'\n'+f}
   case 'blockquote':return kids(n).map(n=>write(n,null,strict)).join('\n\n').split('\n').map(l=>'> '+l).join('\n');
   case 'bullet_list':case 'ordered_list':case 'task_list':
    return kids(n).map((li,i)=>{const prefix=n.type===N.ordered_list?(n.attrs.order+i)+(listMarker||'.')+' ':n.type===N.task_list?(listMarker||'-')+' ['+(li.attrs.checked?'x':' ')+'] ':(listMarker||'-')+' ',c=kids(li),first=write(c.shift()||para(),null,strict),indent=' '.repeat(n.type===N.ordered_list?prefix.length:2),lines=first.split('\n').map((l,j)=>j?indent+l:prefix+l);
     for(const child of c){if(!['bullet_list','ordered_list','task_list'].includes(child.type.name))lines.push('');lines.push(...write(child,null,strict).split('\n').map(l=>indent+l))}return lines.join('\n')}).join('\n');
   case 'image_block':{const a=n.attrs,data=dataToBytes(a.src);if(!data){w.add('Invalid embedded image omitted.');return escapeText(a.alt||'[Image]')}
    let href=imageHref(a.src);
    if(a.align!=='center')w.add('Custom image alignment is not standard Markdown.');
    const title=a.caption?' "'+a.caption.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\n/g,' ')+'"':'';
    return '!['+escapeText(a.alt)+']('+href+title+')'}
   case 'table':{const rows=kids(n),width=Math.max(...rows.map(r=>r.childCount));if(rows[0]&&kids(rows[0]).some(c=>c.type!==N.table_header))w.add('Markdown requires a header row; first row becomes header.');
    const line=r=>{const cells=kids(r);return '| '+Array.from({length:width},(_,i)=>{const c=cells[i];if(!c)return '';if(c.attrs.colspan!==1||c.attrs.rowspan!==1||c.attrs.colwidth||c.childCount!==1||c.firstChild.type!==N.paragraph)w.add('Merged cells, widths and multi-block cells are simplified.');return kids(c).map(n=>write(n,null,strict)).join(' ').replace(/\n/g,' ').replace(/(?<!\\)\|/g,'\\|')}).join(' | ')+' |'};
    return rows.length?[line(rows[0]),'| '+Array(width).fill('---').join(' | ')+' |',...rows.slice(1).map(line)].join('\n'):''}
   default:w.add('Unsupported block exported as text.');return escapeText(n.textContent);
  }
 };
 let previous=null,marker=null;
 return kids(doc).map(n=>{
  let m=null;if(['bullet_list','task_list','ordered_list'].includes(n.type.name)){
   const group=n.type===N.ordered_list?'ordered':'unordered';
   m=group==='ordered'?(previous===group&&marker==='.'?')':'.'):(previous===group&&marker==='-'?'+':'-');
   previous=group;marker=m;
  }else{previous=null;marker=null}
  return write(n,m);
 }).join('\n\n').trimEnd()+'\n';
}
function equivalent(a,b){const norm=doc=>{const nodes=kids(doc).filter(n=>n.type!==N.paragraph||n.content.size);return N.doc.create(null,nodes.length?nodes:[para()])};return norm(a).eq(norm(b))}
export async function exportMarkdown(doc,mode='embedded',name='Document'){
 const htmlNodes=new Set(),strictNodes=new Set(),nodes=kids(doc);
 // Find only blocks requiring HTML. A native round-trip is the criterion,
 // not the presence of formatting that might be expressible in Markdown.
 for(const n of nodes){
  const one=N.doc.create(null,[n]),warnings=new Set();
  const candidate=documentText(one,'embedded',warnings,{});
  const parsed=await readMarkdown(candidate);
  if(warnings.size||parsed.warnings.length||!equivalent(one,parsed.doc)){
   const strictWarnings=new Set(),strictText=documentText(one,'embedded',strictWarnings,{},htmlNodes,new Set([n])),strictParsed=await readMarkdown(strictText);
   if(!strictWarnings.size&&!strictParsed.warnings.length&&equivalent(one,strictParsed.doc))strictNodes.add(n);
   else htmlNodes.add(n);
  }
 }
 let w=new Set(),assets={},text=documentText(doc,'embedded',w,{},htmlNodes,strictNodes),reopened=await readMarkdown(text);
 // Adjacent lists and ambiguous delimiters can interact across block boundaries.
 if(!equivalent(doc,reopened.doc)||reopened.warnings.length||w.size){
  // Resolve only mismatching neighbouring blocks, never convert unrelated content.
  for(let attempts=0;attempts<nodes.length&&!equivalent(doc,reopened.doc);attempts++){
   const a=nodes.filter(n=>n.type!==N.paragraph||n.content.size),b=kids(reopened.doc).filter(n=>n.type!==N.paragraph||n.content.size);
   const i=a.findIndex((n,j)=>!b[j]||!n.eq(b[j]));
   const candidate=[a[i],a[i-1],a[i+1]].find(n=>n&&!htmlNodes.has(n));
   if(!candidate)break;
   htmlNodes.add(candidate);w=new Set();text=documentText(doc,'embedded',w,{},htmlNodes,strictNodes);reopened=await readMarkdown(text);
  }
 }
 reopened.warnings.forEach(x=>w.add(x));
 if(!equivalent(doc,reopened.doc)){
  const a=kids(doc).filter(n=>n.type!==N.paragraph||n.content.size),b=kids(reopened.doc).filter(n=>n.type!==N.paragraph||n.content.size),i=a.findIndex((n,i)=>!b[i]||!n.eq(b[i]));
  w.add('Cannot preserve '+(a[i]?.type.name.replaceAll('_',' ')||'document structure')+' at block '+(Math.max(0,i)+1)+'.');
 }
 if(mode==='assets')text=documentText(doc,mode,w,assets,htmlNodes,strictNodes);
 const blob=mode==='assets'?new Blob([zip({[name+'.md']:text,...assets})],{type:'application/zip'}):new Blob([text],{type:'text/markdown;charset=utf-8'});
 return {text,blob,warnings:[...w],safe:w.size===0};
}

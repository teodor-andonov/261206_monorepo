import {Plugin,NodeSelection,Selection,TextSelection} from 'prosemirror-state';
import {CellSelection,isInTable,selectedRect} from 'prosemirror-tables';
import {Slice,Fragment} from 'prosemirror-model';
import {closeHistory} from 'prosemirror-history';
import {safeHref} from './links.js';
import {showImagePreview} from './image-preview.js';
import {fileImage,languageName,dataToBytes} from './images.js';
export function linkRange(state){
  const mark=state.schema.marks.link,{from,to,$from}=state.selection;
  const existing=$from.marks().find(m=>m.type===mark)||$from.nodeAfter?.marks.find(m=>m.type===mark)||$from.nodeBefore?.marks.find(m=>m.type===mark);
  if(from!==to)return {from,to,href:existing?.attrs.href||''};
  if(!existing)return {from,to,href:''};
  let a=from,b=from,offset=$from.start(),started=false;
  $from.parent.forEach((n,pos)=>{
    const start=offset+pos,end=start+n.nodeSize,match=existing.isInSet(n.marks);
    if(match&&start<=from&&end>=from){a=Math.min(a,start);b=Math.max(b,end);started=true}
    else if(match&&started&&start===b)b=end;
  });
  // Extend left across text nodes split by other marks.
  let previous=true;while(previous){previous=false;$from.parent.forEach((n,pos)=>{const start=offset+pos;if(start+n.nodeSize===a&&existing.isInSet(n.marks)){a=start;previous=true}})}
  return {from:a,to:b,href:existing.attrs.href};
}
export function changeLink(view,value,label=''){
  const {state}=view,range=linkRange(state),mark=state.schema.marks.link,href=safeHref(value);
  if(value&&!href)throw Error('Use an https:, http:, mailto: or tel: link.');
  let tr=closeHistory(state.tr).removeMark(range.from,range.to,mark);
  if(href){
    if(range.from===range.to){const text=label||href;tr.replaceWith(range.from,range.to,state.schema.text(text,[mark.create({href})]));tr.setSelection(TextSelection.create(tr.doc,range.from+text.length))}
    else tr.addMark(range.from,range.to,mark.create({href}));
  }
  tr.removeStoredMark(mark);view.dispatch(tr);return true;
}
export function imageAt(state){
  if(state.selection instanceof NodeSelection&&state.selection.node.type.name==='image_block')return {pos:state.selection.from,node:state.selection.node};
  return null;
}
export function changeImage(view,changes){
  const selected=imageAt(view.state);if(!selected)return false;
  const attrs={...selected.node.attrs,...changes};
  attrs.align=['left','center','right'].includes(attrs.align)?attrs.align:'center';
  attrs.width=Math.max(1,Math.min(12000,Math.round(attrs.width)));
  attrs.height=Math.max(1,Math.min(12000,Math.round(attrs.height)));
  attrs.alt=String(attrs.alt||'').slice(0,1000);attrs.caption=String(attrs.caption||'').slice(0,2000);
  view.dispatch(closeHistory(view.state.tr).setNodeMarkup(selected.pos,null,attrs));return true;
}
export async function insertImages(view,files,onError=()=>{},position=null){
  const state=view.state,bookmark=state.selection.getBookmark();
  try{
    const attrs=[];for(const file of files)attrs.push(await fileImage(file));
    if(!attrs.length)return false;
    // Avoid applying an asynchronous import to a different or modified document.
    if(view.isDestroyed||view.state.doc!==state.doc)throw Error('Document changed while loading images. Please insert again.');
    const tr=closeHistory(view.state.tr);
    if(position!==null)tr.setSelection(Selection.near(tr.doc.resolve(Math.min(position,tr.doc.content.size)),1));
    else tr.setSelection(bookmark.resolve(tr.doc));
    tr.replaceSelection(new Slice(Fragment.fromArray(attrs.map(a=>state.schema.nodes.image_block.create(a))),0,0));
    view.dispatch(tr.scrollIntoView());view.focus();return true;
  }catch(e){onError(e.message||String(e));return false}
}
function clipboardImages(data){
  if(!data)return [];
  const files=[...data.files].filter(f=>f.type.startsWith('image/'));
  if(files.length)return files;
  return [...data.items].filter(i=>i.kind==='file'&&i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);
}
export function spreadsheetRows(text){
  const input=text.replace(/\r\n?/g,'\n');
  if(!input.includes('\t'))return null;
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(c==='"'&&(quoted||!cell)){
      if(quoted&&input[i+1]==='"'){cell+='"';i++}else quoted=!quoted;
    }else if(!quoted&&(c==='\t'||c==='\n')){
      row.push(cell);cell='';
      if(c==='\n'){rows.push(row);row=[]}
    }else cell+=c;
  }
  if(quoted)return null;
  if(row.length||cell||!rows.length){row.push(cell);rows.push(row)}
  const width=Math.max(...rows.map(r=>r.length));
  if(width<2||width>100||rows.length>1000||width*rows.length>10000)return null;
  return rows.map(r=>Array.from({length:width},(_,i)=>r[i]||''));
}
function cellContent(schema,text){
  return text.split('\n').map(s=>schema.nodes.paragraph.create(null,s?schema.text(s):null));
}
export function pasteSpreadsheet(view,rows){
  const {state}=view,s=state.schema;
  const table=s.nodes.table.create(null,rows.map(row=>s.nodes.table_row.create(null,row.map(text=>s.nodes.table_cell.create(null,cellContent(s,text))))));
  if(isInTable(state)){
    // Let ProseMirror tableEditing's normal clipboard algorithm tile/expand the grid.
    const wrapped=new Slice(Fragment.from(table),0,0);
    let applied=false;
    view.someProp('handlePaste',fn=>{if(fn===richPaste)return false;if(fn(view,new Event('paste'),wrapped)){applied=true;return true}return false});
    if(applied)return true;
    return false;
  }
  view.dispatch(closeHistory(state.tr).replaceSelectionWith(table).scrollIntoView());return true;
}
function richPaste(view,event){
  const data=event.clipboardData;if(!data)return false;
  const images=clipboardImages(data);
  if(images.length){insertImages(view,images,view.richError);return true}
  if(view.state.selection.$from.parent.type.name==='code_block')return false;
  const text=data.getData('text/plain'),html=data.getData('text/html');
  // Native spreadsheet HTML goes through the table plugin, not our TSV path.
  if(html&&/<table\b/i.test(html))return false;
  const rows=spreadsheetRows(text);
  return rows?pasteSpreadsheet(view,rows):false;
}
export function richPlugin(){
  return new Plugin({props:{
    handlePaste:richPaste,
    handleDrop(view,event){
      const images=clipboardImages(event.dataTransfer);if(!images.length)return false;
      event.preventDefault();const pos=view.posAtCoords({left:event.clientX,top:event.clientY})?.pos;
      insertImages(view,images,view.richError,pos??null);return true;
    },
    handleClick(view,pos,event){
      const a=event.target.closest?.('a');if(a){event.preventDefault();const href=safeHref(a.getAttribute('href'));if(href&&(event.ctrlKey||event.metaKey))window.open(href,'_blank','noopener,noreferrer');return false}
      return false;
    }
  }});
}
export function setCodeLanguage(view,value){
  const {$from}=view.state.selection;
  for(let d=$from.depth;d>0;d--)if($from.node(d).type.name==='code_block'){
    view.dispatch(closeHistory(view.state.tr).setNodeMarkup($from.before(d),null,{language:languageName(value)}));return true
  }
  return false;
}
export function currentCodeLanguage(state){const {$from}=state.selection;return $from.parent.type.name==='code_block'?$from.parent.attrs.language:null}
export function tableContext(state){return isInTable(state)}
export function selectTable(view){
  if(!isInTable(view.state))return false;
  const rect=selectedRect(view.state);
  const first=rect.tableStart+rect.map.map[0],last=rect.tableStart+rect.map.map.at(-1);
  view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc,first,last)));return true;
}
export function installImageView(node,view,getPos){
  const figure=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption'),handle=document.createElement('button');
  figure.className='image-block';figure.contentEditable='false';
  handle.className='image-resize';handle.type='button';handle.title='Resize image';handle.setAttribute('aria-label','Resize image');handle.textContent='↘';
  img.draggable=false;img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','Preview image');img.title='Preview image (Alt+click to select only)';figure.append(img,caption,handle);let current=node;
  function render(n){
    current=n;const a=n.attrs;
    figure.dataset.align=a.align;figure.dataset.image='';
    if(img.getAttribute('src')!==a.src)img.src=a.src;
    img.alt=a.alt;img.width=a.width;img.height=a.height;
    caption.textContent=a.caption;caption.hidden=!a.caption;
  }
  render(node);
  function choose(){const pos=getPos();if(typeof pos==='number')view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc,pos)).setMeta('addToHistory',false))}
  function preview(){choose();showImagePreview(current.attrs,()=>{if(!view.isDestroyed)view.focus()})}
  figure.addEventListener('click',e=>{if(e.target===handle)return;choose();if(e.target===img&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();preview()}});
  img.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();preview()}});

  handle.addEventListener('pointerdown',e=>{
    e.preventDefault();e.stopPropagation();choose();handle.setPointerCapture(e.pointerId);
    const old=current.attrs,rect=img.getBoundingClientRect(),origin=e.clientX,ratio=old.height/old.width,scale=old.width/Math.max(1,rect.width);
    const direction=old.align==='right'?-1:1;let width=old.width;
    const move=ev=>{width=Math.round(Math.max(40,Math.min(12000,12000/ratio,old.width+(ev.clientX-origin)*scale*direction)));img.width=width;img.height=Math.max(1,Math.round(width*ratio))};
    const cleanup=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',up);handle.removeEventListener('pointercancel',cancel)};
    const up=()=>{cleanup();const pos=getPos();if(typeof pos==='number')view.dispatch(closeHistory(view.state.tr).setNodeMarkup(pos,null,{...old,width,height:Math.max(1,Math.round(width*ratio))}))};
    const cancel=()=>{cleanup();render(current)};
    handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',up);handle.addEventListener('pointercancel',cancel);
  });
  handle.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();choose();const a=current.attrs,width=Math.max(40,Math.min(12000,a.width+(e.key==='ArrowRight'?10:-10)));changeImage(view,{width,height:Math.max(1,Math.round(width*a.height/a.width))});
  });
  return {dom:figure,update(n){if(n.type!==current.type)return false;render(n);return true},selectNode(){figure.classList.add('ProseMirror-selectednode')},deselectNode(){figure.classList.remove('ProseMirror-selectednode')},stopEvent:e=>handle.contains(e.target)||(e.target===img&&['click','keydown','keyup'].includes(e.type)),ignoreMutation:()=>true};
}

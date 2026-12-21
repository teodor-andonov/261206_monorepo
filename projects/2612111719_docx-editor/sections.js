import {Plugin,PluginKey,TextSelection} from 'prosemirror-state';
import {Decoration,DecorationSet} from 'prosemirror-view';
import {closeHistory} from 'prosemirror-history';
const sectionsKey=new PluginKey('document-sections');
export function topBlocks(doc){
  const rows=[];doc.forEach((node,from,index)=>rows.push({node,from,to:from+node.nodeSize,index}));return rows;
}
function sectionEnd(rows,index){
  const level=rows[index].node.attrs.level;
  for(let i=index+1;i<rows.length;i++)if(rows[i].node.type.name==='heading'&&rows[i].node.attrs.level<=level)return rows[i].from;
  return rows.at(-1).to;
}
export function collapsedAt(state,pos){return sectionsKey.getState(state)?.has(pos)||false}
export function toggleSection(view,pos){
  const rows=topBlocks(view.state.doc),i=rows.findIndex(r=>r.from===pos&&r.node.type.name==='heading');if(i<0)return false;
  const closing=!collapsedAt(view.state,pos),end=sectionEnd(rows,i);
  let tr=view.state.tr.setMeta(sectionsKey,{toggle:pos}).setMeta('addToHistory',false);
  if(closing&&view.state.selection.to>rows[i].to&&view.state.selection.from<end)tr=tr.setSelection(TextSelection.create(tr.doc,rows[i].to-1));
  view.dispatch(tr);return true;
}
export function revealSection(view,pos){
  const rows=topBlocks(view.state.doc),set=sectionsKey.getState(view.state);
  const hidden=[...set].filter(p=>{const i=rows.findIndex(r=>r.from===p);return i>=0&&pos>=rows[i].to&&pos<sectionEnd(rows,i)});
  if(hidden.length)view.dispatch(view.state.tr.setMeta(sectionsKey,{remove:hidden}).setMeta('addToHistory',false));
}
export function toggleTask(view,pos){
  const node=view.state.doc.nodeAt(pos);
  if(!node||node.type.name!=='list_item')return false;
  const $pos=view.state.doc.resolve(pos);
  if($pos.parent.type.name!=='task_list')return false;
  view.dispatch(closeHistory(view.state.tr).setNodeMarkup(pos,null,{...node.attrs,checked:!node.attrs.checked}));return true;
}
function widgetButton(label,text,className,onClick){
  const b=document.createElement('button');b.type='button';b.className=className;b.textContent=text;b.setAttribute('aria-label',label);b.title=label;b.contentEditable='false';
  b.addEventListener('mousedown',e=>e.preventDefault());
  b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();onClick()});return b;
}
function decorations(state){
  const rows=topBlocks(state.doc),collapsed=sectionsKey.getState(state),decos=[];
  let hideUntil=-1;
  for(const r of rows){
    const hidden=r.from<hideUntil;
    const classes=[];
    if(hidden)classes.push('section-collapsed');
    if(classes.length)decos.push(Decoration.node(r.from,r.to,{class:classes.join(' ')}));
    if(!hidden&&r.node.type.name==='heading'){
      const closed=collapsed.has(r.from),end=sectionEnd(rows,r.index);
      if(end>r.to){
        decos.push(Decoration.widget(r.from+1,(view,getPos)=>{const b=widgetButton(closed?'Expand section':'Collapse section','','section-toggle',()=>toggleSection(view,getPos()-1));b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';b.setAttribute('aria-expanded',String(!closed));return b},{side:-1,key:'heading-'+r.from+'-'+closed,ignoreSelection:true,stopEvent:()=>true}));
        if(closed)hideUntil=end;
      }
    }
  }
  state.doc.descendants((node,pos,parent)=>{
    if(node.type.name==='list_item'&&parent?.type.name==='task_list'){
      decos.push(Decoration.widget(pos+2,(view,getPos)=>{
        const b=widgetButton(node.attrs.checked?'Mark incomplete':'Mark complete',node.attrs.checked?'✓':'','task-toggle',()=>toggleTask(view,getPos()-2));b.setAttribute('role','checkbox');b.setAttribute('aria-checked',String(node.attrs.checked));return b;
      },{side:-1,key:'task-'+pos+'-'+node.attrs.checked,ignoreSelection:true,stopEvent:()=>true}));
      if(node.attrs.checked)decos.push(Decoration.node(pos,pos+node.nodeSize,{class:'task-done'}));
    }
  });
  return DecorationSet.create(state.doc,decos);
}
export function sectionsPlugin(){
  return new Plugin({
    key:sectionsKey,state:{init:()=>new Set(),apply(tr,old){
      const next=new Set();
      for(const pos of old){const p=tr.mapping.mapResult(pos,1);if(!p.deleted&&tr.doc.nodeAt(p.pos)?.type.name==='heading')next.add(p.pos)}
      const meta=tr.getMeta(sectionsKey);
      if(meta?.toggle!==undefined){if(next.has(meta.toggle))next.delete(meta.toggle);else next.add(meta.toggle)}
      for(const p of meta?.remove||[])next.delete(p);
      return next;
    }},
    props:{decorations}
  });
}

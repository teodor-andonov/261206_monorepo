import {Plugin,PluginKey,Selection,TextSelection,NodeSelection} from 'prosemirror-state';
import {Decoration,DecorationSet} from 'prosemirror-view';
import {Fragment,DOMSerializer} from 'prosemirror-model';
import {closeHistory} from 'prosemirror-history';
import {topBlocks} from './sections.js';
const listNames=new Set(['bullet_list','ordered_list','task_list']);
function childrenOf(doc,parentPos=null){
  const parent=parentPos===null?doc:doc.nodeAt(parentPos),start=parentPos===null?0:parentPos+1;
  if(!parent)return [];
  const rows=[];parent.forEach((node,offset,index)=>rows.push({node,from:start+offset,to:start+offset+node.nodeSize,index,parentPos}));
  return rows;
}
export function listScope(doc,from,to=from){
  // The innermost common list owns independently editable list-item blocks.
  const a=doc.resolve(Math.min(from,doc.content.size)),b=doc.resolve(Math.min(to,doc.content.size));
  for(let d=a.depth;d>0;d--){
    if(!listNames.has(a.node(d).type.name))continue;
    if(to<=a.end(d)&&from>=a.start(d))return a.before(d);
  }
  return null;
}
export function rowsFor(doc,from,to=from){return childrenOf(doc,listScope(doc,from,to))}
export class BlockSelection extends Selection{
  constructor($anchor,$head){super($anchor,$head);this.visible=false}
  static create(doc,anchor,head){return new BlockSelection(doc.resolve(anchor),doc.resolve(head))}
  eq(other){return other instanceof BlockSelection&&other.anchor===this.anchor&&other.head===this.head}
  map(doc,mapping){
    const a=mapping.map(this.from,1),b=mapping.map(this.to,-1);
    if(a>=b)return Selection.near(doc.resolve(Math.min(a,doc.content.size)),1);
    return rangeSelection(doc,a,b,this.anchor>this.head);
  }
  toJSON(){return {type:'testlab-blocks',anchor:this.anchor,head:this.head}}
  static fromJSON(doc,json){return BlockSelection.create(doc,json.anchor,json.head)}
  getBookmark(){
    const make=(a,b)=>({map:m=>make(m.map(a,1),m.map(b,-1)),resolve:doc=>a!==b?rangeSelection(doc,Math.min(a,b),Math.max(a,b),a>b):Selection.near(doc.resolve(Math.min(a,doc.content.size)))});
    return make(this.anchor,this.head);
  }
}
Selection.jsonID('testlab-blocks',BlockSelection);
function rangeSelection(doc,from,to,reverse=false){
  const rows=rowsFor(doc,from,to),selected=rows.filter(r=>r.to>from&&r.from<to);
  if(!selected.length)return Selection.near(doc.resolve(Math.min(from,doc.content.size)));
  const a=selected[0].from,b=selected.at(-1).to;
  return BlockSelection.create(doc,reverse?b:a,reverse?a:b);
}
export function selectedBlocks(state){
  const {from,to}=state.selection,rows=rowsFor(state.doc,from,to);
  if(from===to){
    const r=rows.find(x=>x.from<=from&&from<x.to)||rows.at(-1);return r?[r]:[];
  }
  return rows.filter(r=>r.to>from&&r.from<to);
}
export function selectRow(view,row,extend=false){
  if(!row)return false;
  let a=row.from,b=row.to;
  if(extend&&view.state.selection instanceof BlockSelection){
    a=Math.min(a,view.state.selection.from);b=Math.max(b,view.state.selection.to);
  }
  view.dispatch(view.state.tr.setSelection(rangeSelection(view.state.doc,a,b)).setMeta('addToHistory',false));return true;
}
export function selectBlock(view,index,extend=false){
  return selectRow(view,topBlocks(view.state.doc)[index],extend);
}
function selectInserted(tr,pos,size){return tr.setSelection(BlockSelection.create(tr.doc,pos,pos+size))}
function restoreMovedSelection(tr,state,from,pos,size){
  if(state.selection instanceof BlockSelection)return selectInserted(tr,pos,size);
  const a=pos+state.selection.anchor-from,b=pos+state.selection.head-from;
  if(state.selection instanceof NodeSelection)return tr.setSelection(NodeSelection.create(tr.doc,pos));
  try{return tr.setSelection(TextSelection.create(tr.doc,a,b))}catch{return tr.setSelection(Selection.near(tr.doc.resolve(pos+1)))}
}
export function moveBlocks(state,dispatch,targetIndex){
  const selected=selectedBlocks(state);if(!selected.length)return false;
  const first=selected[0],last=selected.at(-1),rows=childrenOf(state.doc,first.parentPos??null);
  if(targetIndex<0||targetIndex>rows.length||targetIndex>=first.index&&targetIndex<=last.index+1)return false;
  if(dispatch){
    // Swap adjacent sibling ranges in a single replacement so list structure and text offsets survive.
    const content=Fragment.fromArray(selected.map(r=>r.node)),tr=closeHistory(state.tr);
    const before=targetIndex<first.index;
    const a=before?rows[targetIndex].from:first.from,b=before?last.to:rows[targetIndex-1].to;
    const other=Fragment.fromArray((before?rows.slice(targetIndex,first.index):rows.slice(last.index+1,targetIndex)).map(r=>r.node));
    const pos=before?a:a+other.size;
    tr.replaceWith(a,b,before?content.append(other):other.append(content));
    dispatch(restoreMovedSelection(tr,state,first.from,pos,content.size).scrollIntoView());
  }return true;
}
export function moveLine(view,direction){
  const rows=selectedBlocks(view.state);if(!rows.length)return false;
  return moveBlocks(view.state,view.dispatch,direction<0?rows[0].index-1:rows.at(-1).index+2);
}
export function duplicateBlocks(state,dispatch){
  const selected=selectedBlocks(state);if(!selected.length)return false;
  if(dispatch){const content=Fragment.fromArray(selected.map(r=>r.node)),pos=selected.at(-1).to,tr=closeHistory(state.tr).insert(pos,content);dispatch(selectInserted(tr,pos,content.size))}
  return true;
}
export function deleteBlocks(state,dispatch){
  const selected=selectedBlocks(state);if(!selected.length)return false;
  if(dispatch){
    const first=selected[0],last=selected.at(-1),parent=first.parentPos===null||first.parentPos===undefined?null:state.doc.nodeAt(first.parentPos);
    const removeList=parent&&selected.length===parent.childCount;
    const from=removeList?first.parentPos:first.from,to=removeList?from+parent.nodeSize:last.to;
    const tr=closeHistory(state.tr).delete(from,to);
    if(!tr.doc.childCount)tr.insert(0,state.schema.nodes.paragraph.create());
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(from,tr.doc.content.size)),1));dispatch(tr)
  }return true;
}
export function asTextSelection(view){
  const s=view.state.selection;if(!(s instanceof BlockSelection))return;
  const a=Selection.findFrom(view.state.doc.resolve(s.from),1,true),b=Selection.findFrom(view.state.doc.resolve(s.to),-1,true);
  if(a&&b&&a.from<=b.to&&a.from<=s.to&&b.to>=s.from)view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,a.from,b.to)).setMeta('addToHistory',false));
}
export async function copyBlocks(view){
  const rows=selectedBlocks(view.state);if(!rows.length)return false;
  let content=Fragment.fromArray(rows.map(r=>r.node));
  if(rows[0].parentPos!==null&&rows[0].parentPos!==undefined){const p=view.state.doc.nodeAt(rows[0].parentPos);content=Fragment.from(p.copy(content))}
  const box=document.createElement('div');box.append(DOMSerializer.fromSchema(view.state.schema).serializeFragment(content));
  const text=rows.map(r=>r.node.textBetween(0,r.node.content.size,'\n')).join('\n');
  if(navigator.clipboard?.write&&globalThis.ClipboardItem){
    await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([text],{type:'text/plain'}),'text/html':new Blob([box.innerHTML],{type:'text/html'})})]);
  }else if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
  else throw Error('Clipboard access unavailable');
  return true;
}

export function lineSelectionPlugin(){
  return new Plugin({key:new PluginKey('line-selection'),props:{
    decorations(state){
      if(!(state.selection instanceof BlockSelection))return null;
      return DecorationSet.create(state.doc,selectedBlocks(state).map(r=>Decoration.node(r.from,r.to,{class:'line-selected'})));
    },
    handleKeyDown(view,event){
      if(!(view.state.selection instanceof BlockSelection))return false;
      if(event.key==='Escape'){asTextSelection(view);return true}
      if(event.key==='Delete'||event.key==='Backspace')return deleteBlocks(view.state,view.dispatch);
      if(event.key==='ArrowDown'||event.key==='ArrowUp'){
        const s=selectedBlocks(view.state);if(!s.length)return false;
        const idx=event.key==='ArrowDown'?s.at(-1).index+1:s[0].index-1,rows=childrenOf(view.state.doc,s[0].parentPos??null);
        if(idx>=0&&idx<rows.length){selectRow(view,rows[idx],event.shiftKey);return true}
      }
      return false;
    }
  }});
}

import { invariant, copyJson } from '../core/json.js';
import { indexBlocks } from '../core/model.js';

function siblingEntries(doc,ids){
  const index=indexBlocks(doc),entries=[...new Set(ids)].map(id=>index.get(id));
  invariant(entries.length&&entries.every(e=>e?.parent),"selection","select non-root blocks");
  const parent=entries[0].parent;
  invariant(entries.every(e=>e.parent.id===parent.id),"selection","only siblings can be edited together");
  return {parent,blocks:parent.children.filter(b=>entries.some(e=>e.block.id===b.id))};
}
function shiftOrder(tx,ids,direction){
  const {parent,blocks}=siblingEntries(tx.draft,ids),set=new Set(blocks.map(b=>b.id));
  const list=parent.children;
  if(direction<0){for(let i=1;i<list.length;i++)if(set.has(list[i].id)&&!set.has(list[i-1].id))[list[i-1],list[i]]=[list[i],list[i-1]];}
  else{for(let i=list.length-2;i>=0;i--)if(set.has(list[i].id)&&!set.has(list[i+1].id))[list[i],list[i+1]]=[list[i+1],list[i]];}
}
function stack(tx,ids,front){
  const {parent,blocks}=siblingEntries(tx.draft,ids),selected=new Set(ids);
  const order=parent.children.map((b,i)=>({b,i})).sort((a,b)=>a.b.placement.drawOrder-b.b.placement.drawOrder||a.i-b.i).map(v=>v.b);
  const active=order.filter(b=>selected.has(b.id)),rest=order.filter(b=>!selected.has(b.id));
  (front?[...rest,...active]:[...active,...rest]).forEach((b,i)=>{b.placement.drawOrder=i;});
}
function relocate(tx,ids,target){
  const {blocks}=siblingEntries(tx.draft,ids);
  for(const b of blocks)tx.move(b.id,target);
}
function freeGesture(tx,items,dx,dy,resize){
  for(const item of items){
    const b=tx.block(item.id);
    if(resize){
      const w=Math.max(8,Math.round(item.width+dx)),h=Math.max(8,Math.round(item.height+dy));
      b.placement.size={x:{mode:"fixed",value:w},y:{mode:"fixed",value:h}};
      // A container has its own authored extent; resize both outer and inner.
      if(b.kind==="container")b.extent=copyJson(b.placement.size);
    }else{
      b.placement.byLayout.freeform.x=item.x+Math.round(dx);
      b.placement.byLayout.freeform.y=item.y+Math.round(dy);
    }
  }
}
function insertionOptions(parent,type){
  const size={x:{mode:"fit"},y:{mode:"fit"}},byLayout={};
  if(parent.layout.type==="freeform"){
    byLayout.freeform={x:24+parent.children.length*20,y:24+parent.children.length*20};
    size.x={mode:"fixed",value:240};size.y={mode:"fixed",value:160};
  }
  if(parent.layout.type==="grid"){
    const n=parent.layout.columns*parent.layout.rows;
    // Find the first free cell without materialising every covered grid cell.
    const spans=parent.children.map(b=>b.placement.byLayout.grid);
    let i=0;
    while(i<n-1){
      const x=i%parent.layout.columns+1,y=Math.floor(i/parent.layout.columns)+1;
      const covered=spans.filter(p=>p.row<=y&&y<p.row+p.rowSpan&&p.column<=x&&x<p.column+p.columnSpan);
      if(!covered.length)break;
      i+=Math.max(...covered.map(p=>p.column+p.columnSpan-x));
    }
    i=Math.min(i,n-1);
    byLayout.grid={column:i%parent.layout.columns+1,row:Math.floor(i/parent.layout.columns)+1,columnSpan:1,rowSpan:1};
    size.x={mode:"fill"};size.y={mode:"fill"};
  }
  const placement={drawOrder:Math.max(0,...parent.children.map(b=>b.placement.drawOrder))+1,size,byLayout};
  return type==="container"?{placement,extent:{x:{mode:"fixed",value:240},y:{mode:"fixed",value:160}},layout:{type:"flow",direction:"vertical",padding:12,gap:8},appearance:{background:"#ffffff",border:"1px solid #cccccc"}}:{placement};
}

export { siblingEntries, shiftOrder, stack, relocate, freeGesture, insertionOptions };

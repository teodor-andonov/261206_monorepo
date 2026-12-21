// Grid operations use exclusive end lines, exactly like the document model.
export const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
export function tracks(sizes, start, gap=0) {
  let position=start;
  return sizes.map(size=>{const track={start:position,end:position+size};position+=size+gap;return track});
}
export function cellAt(axis, position) {
  let closest=0,distance=Infinity;
  axis.forEach((track,i)=>{const d=position<track.start?track.start-position:position>track.end?position-track.end:0;if(d<distance){distance=d;closest=i}});
  return closest+1;
}
export function lineAt(axis,position,end=false) {
  const points=end?axis.map(t=>t.end):axis.map(t=>t.start);
  let closest=0;
  points.forEach((p,i)=>{if(Math.abs(position-p)<Math.abs(position-points[closest]))closest=i});
  return closest+(end?2:1);
}
export function areaRect(grid,area) {
  const left=grid.x[area.x1-1].start,top=grid.y[area.y1-1].start;
  return {left,top,width:grid.x[area.x2-2].end-left,height:grid.y[area.y2-2].end-top};
}
export function moveAreas(areas,dx,dy,columns,rows) {
  dx=clamp(dx,1-Math.min(...areas.map(a=>a.x1)),columns+1-Math.max(...areas.map(a=>a.x2)));
  dy=clamp(dy,1-Math.min(...areas.map(a=>a.y1)),rows+1-Math.max(...areas.map(a=>a.y2)));
  return areas.map(a=>({x1:a.x1+dx,x2:a.x2+dx,y1:a.y1+dy,y2:a.y2+dy}));
}
export function resizeArea(area,handle,grid,point) {
  const a={...area};
  if(handle.includes('w'))a.x1=clamp(lineAt(grid.x,point.x),1,a.x2-1);
  if(handle.includes('e'))a.x2=clamp(lineAt(grid.x,point.x,true),a.x1+1,grid.x.length+1);
  if(handle.includes('n'))a.y1=clamp(lineAt(grid.y,point.y),1,a.y2-1);
  if(handle.includes('s'))a.y2=clamp(lineAt(grid.y,point.y,true),a.y1+1,grid.y.length+1);
  return a;
}
export function fitArea(area,columns,rows,x=1,y=1) {
  const w=Math.min(area.x2-area.x1,columns),h=Math.min(area.y2-area.y1,rows);
  x=clamp(x,1,columns-w+1);y=clamp(y,1,rows-h+1);
  return {x1:x,y1:y,x2:x+w,y2:y+h};
}
export function locate(nodes,id,parent=null) {
  for(let index=0;index<nodes.length;index++){
    const node=nodes[index];if(node.id===id)return {node,parent,nodes,index};
    const found=locate(node.children||[],id,node);if(found)return found;
  }
  return null;
}
export function contains(node,id) {return node.id===id||(node.children||[]).some(n=>contains(n,id))}
export function canContain(node) {return node?.type==='card'&&!node.source&&!node.reference&&!node.slot}
export function isRequired(node) {return Boolean(node?.slot||node?.variant==='site-logo')}
export function canRemove(found,protectedId=()=>false) {
  return Boolean(found?.parent&&!protectedId(found.node.id)&&!isRequired(found.node));
}
// One immutable candidate per gesture; validation/history belongs to the host.
export function editCanvas(nodes,ids,operation,{protectedId=()=>false,makeId=()=>crypto.randomUUID()}={}) {
  const result=structuredClone(nodes),found=ids.map(id=>locate(result,id));
  if(!found.length||found.some(f=>!f)||found.some(f=>f.parent!==found[0].parent))throw Error('Select siblings in one Box.');
  if(operation.kind==='areas'){
    found.forEach((f,i)=>{if(!f.parent||!f.node.area)throw Error('Root geometry belongs to its scope.');f.node.area={...operation.areas[i]}});
  }else if(operation.kind==='reparent'){
    const f=found[0],target=locate(result,operation.parent)?.node;
    if(found.length!==1||!canRemove(f,protectedId)||!canContain(target)||contains(f.node,target.id))throw Error('This object cannot move into that Box.');
    f.nodes.splice(f.index,1);f.node.area={...operation.area};target.children??=[];target.children.push(f.node);
  }else if(operation.kind==='duplicate'){
    if(found.some(f=>!canRemove(f,protectedId)))throw Error('Required objects cannot be duplicated.');
    const renew=node=>{node.id=makeId();(node.children||[]).forEach(renew)};
    const copies=found.map(f=>{const n=structuredClone(f.node);renew(n);return n});
    found[0].nodes.push(...copies);return {nodes:result,ids:copies.map(n=>n.id)};
  }else if(operation.kind==='delete'){
    if(found.some(f=>!canRemove(f,protectedId)))throw Error('Required objects cannot be deleted.');
    for(const f of [...found].sort((a,b)=>b.index-a.index))f.nodes.splice(f.index,1);
    return {nodes:result,ids:[]};
  }else if(operation.kind==='order'){
    const siblings=found[0].nodes,selected=new Set(ids),forward=operation.direction==='forward';
    if(forward){for(let i=siblings.length-2;i>=0;i--)if(selected.has(siblings[i].id)&&!selected.has(siblings[i+1].id))[siblings[i],siblings[i+1]]=[siblings[i+1],siblings[i]]}
    else for(let i=1;i<siblings.length;i++)if(selected.has(siblings[i].id)&&!selected.has(siblings[i-1].id))[siblings[i],siblings[i-1]]=[siblings[i-1],siblings[i]];
  }else throw Error('Unknown canvas operation.');
  return {nodes:result,ids};
}

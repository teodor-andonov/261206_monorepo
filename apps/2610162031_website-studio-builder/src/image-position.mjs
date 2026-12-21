// Instance-owned image framing; never edits the asset or its owner binding.
export const centredPoint=()=>({x:50,y:50});
export function validateFocalPoint(node,fail){
  if(node.focalPoint===undefined)return;
  const p=node.focalPoint;
  if(node.type!=='image'||!p||typeof p!=='object'||Array.isArray(p)||
    Object.keys(p).length!==2||!['x','y'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=100))
    fail('Image focal point requires x and y percentages from 0 to 100: '+node.id);
}
export function pointFromPointer(rect,p){
  const percentage=(value,start,size)=>Math.round(Math.max(0,Math.min(100,(value-start)/size*100)));
  return {x:percentage(p.x,rect.left,rect.width),y:percentage(p.y,rect.top,rect.height)};
}
export function imagePositionStyle(node){
  if(!node.focalPoint||node.fit==='contain')return '';
  const {x,y}=node.focalPoint;
  return Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=100&&y>=0&&y<=100
    ?' style="object-position:'+x+'% '+y+'%"':'';
}

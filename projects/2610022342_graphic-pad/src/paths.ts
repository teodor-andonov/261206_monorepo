import { SVGPathData, SVGPathDataTransformer } from 'svg-pathdata';
import type { Point } from './document';
export type PathCommand = { type:number; relative?:boolean; x?:number; y?:number; x1?:number; y1?:number; x2?:number; y2?:number; [key:string]:number|boolean|undefined };
const { MOVE_TO:M, LINE_TO:L, CURVE_TO:C, CLOSE_PATH:Z, ARC:A }=SVGPathData;
const point=(c:{x?:number;y?:number}):Point=>({x:c.x!,y:c.y!});
const lerp=(a:Point,b:Point):Point=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export const encodePath=(commands:PathCommand[])=>new SVGPathData(commands as any).encode();
export function editablePath(d:string):PathCommand[] {
  const path=new SVGPathData(d);
  if(path.commands.some(c=>c.type===A))throw new Error('Arc paths remain intact. Edit their SVG source; node mode currently supports lines and Bézier curves.');
  return path.toAbs().transform(SVGPathDataTransformer.NORMALIZE_HVZ(false,true,true,false)).normalizeST().qtToC().commands as PathCommand[];
}
function subpath(commands:PathCommand[],index:number) {
  if(!commands[index]||commands[index].type===Z)throw new Error('Select a path node.');
  let start=index,end=index;while(start>0&&commands[start].type!==M)start--;
  while(end+1<commands.length&&commands[end+1].type!==M)end++;
  return {start,end};
}
export function splitAfter(commands:PathCommand[],index:number):PathCommand[] {
  const result=structuredClone(commands),a=result[index];subpath(result,index);const b=result[index+1];
  if(!b||b.type===M||b.type===Z){const end=b?.type===Z?result[subpath(result,index).start]:{x:a.x!+40,y:a.y!};const middle=lerp(point(a),point(end));result.splice(index+1,0,{type:L,relative:false,...middle});return result;}
  if(b.type===L){result.splice(index+1,0,{type:L,relative:false,...lerp(point(a),point(b))});return result;}
  if(b.type!==C)throw new Error('This segment is not supported by node editing.');
  const p0=point(a),p1={x:b.x1!,y:b.y1!},p2={x:b.x2!,y:b.y2!},p3=point(b);
  const q0=lerp(p0,p1),q1=lerp(p1,p2),q2=lerp(p2,p3),r0=lerp(q0,q1),r1=lerp(q1,q2),s=lerp(r0,r1);
  result.splice(index+1,1,{type:C,relative:false,x1:q0.x,y1:q0.y,x2:r0.x,y2:r0.y,...s},{type:C,relative:false,x1:r1.x,y1:r1.y,x2:q2.x,y2:q2.y,...p3});return result;
}
export function removeNode(commands:PathCommand[],index:number):PathCommand[] {
  const result=structuredClone(commands),{start,end}=subpath(result,index);
  if(result.slice(start,end+1).filter(c=>c.type!==Z).length<=2)throw new Error('Keep at least two nodes in a subpath.');
  if(result[index].type===M){const next=result[index+1];result[index+1]={type:M,relative:false,...point(next)};}
  result.splice(index,1);return result;
}
export function movePathNode(commands:PathCommand[],index:number,p:Point,key='',breakTangent=true):PathCommand[] {
  const result=structuredClone(commands);subpath(result,index);const c=result[index],next=result[index+1];
  if(!key){const dx=p.x-c.x!,dy=p.y-c.y!;if(c.type===C){c.x2!+=dx;c.y2!+=dy;}if(next?.type===C){next.x1!+=dx;next.y1!+=dy;}c.x=p.x;c.y=p.y;}
  else {
    const previous=result[index-1],anchor=key==='1'?previous:c,opposite=key==='1'?previous:next,other=key==='1'?'2':'1';
    if(!breakTangent&&anchor&&opposite?.type===C){
      const ox=opposite[`x${other}`] as number-anchor.x!,oy=opposite[`y${other}`] as number-anchor.y!;
      const dx=(c[`x${key}`] as number)-anchor.x!,dy=(c[`y${key}`] as number)-anchor.y!,length=Math.hypot(ox,oy),oldLength=Math.hypot(dx,dy);
      if(oldLength>0&&length>0&&Math.abs(ox*dy-oy*dx)/(length*oldLength)<.01&&ox*dx+oy*dy<0){
        const vx=p.x-anchor.x!,vy=p.y-anchor.y!,size=Math.hypot(vx,vy);
        if(size){opposite[`x${other}`]=anchor.x!-vx/size*length;opposite[`y${other}`]=anchor.y!-vy/size*length;}
      }
    }
    c[`x${key}`]=p.x;c[`y${key}`]=p.y;
  }
  return result;
}
export function shapeNode(commands:PathCommand[],index:number,smooth:boolean):PathCommand[] {
  const result=structuredClone(commands),{start,end}=subpath(result,index),c=result[index],p=point(c);
  const prev=index>start?result[index-1]:null,next=index<end&&result[index+1].type!==Z?result[index+1]:null;
  if(!smooth){if(c.type===C){c.x2=p.x;c.y2=p.y;}if(next?.type===C){next.x1=p.x;next.y1=p.y;}return result;}
  const a=prev?point(prev):p,b=next?point(next):p,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)||1;
  if(prev){if(c.type===L){c.type=C;c.x1=a.x+(p.x-a.x)/3;c.y1=a.y+(p.y-a.y)/3;}const arm=Math.hypot(p.x-a.x,p.y-a.y)/3;c.x2=p.x-dx/length*arm;c.y2=p.y-dy/length*arm;}
  if(next){if(next.type===L){next.type=C;next.x2=b.x-(b.x-p.x)/3;next.y2=b.y-(b.y-p.y)/3;}const arm=Math.hypot(b.x-p.x,b.y-p.y)/3;next.x1=p.x+dx/length*arm;next.y1=p.y+dy/length*arm;}
  return result;
}
export function segmentType(commands:PathCommand[],index:number,curve:boolean):PathCommand[] {
  const result=structuredClone(commands);subpath(result,index);const a=result[index],b=result[index+1];
  if(!b||!([L,C] as number[]).includes(b.type))throw new Error('Select the node at the start of a line or curve.');
  result[index+1]=curve?{type:C,relative:false,x1:a.x!+(b.x!-a.x!)/3,y1:a.y!+(b.y!-a.y!)/3,x2:a.x!+(b.x!-a.x!)*2/3,y2:a.y!+(b.y!-a.y!)*2/3,x:b.x,y:b.y}:{type:L,relative:false,x:b.x,y:b.y};return result;
}
export function toggleClosed(commands:PathCommand[],index:number):PathCommand[] {
  const result=structuredClone(commands),{end}=subpath(result,index);
  if(result[end].type===Z)result.splice(end,1);else result.splice(end+1,0,{type:Z});return result;
}

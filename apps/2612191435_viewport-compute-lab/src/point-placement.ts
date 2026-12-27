import {add,sub,mul,dot,length,frame,type Frame,type V,type CurveDefinition} from '../portable-project/core.ts';
export type AxisLock='none'|'U'|'V';
export type PointSnap={point:V;reference:string;kind:'point'|'endpoint'|'midpoint';parameter?:number;preferred?:boolean;visible?:boolean};
export type PointPlacement={frame:Frame;workplane:string;snaps:PointSnap[];objectSnap:boolean;gridStep:number;axis:AxisLock;anchor:V};
export type PlacementHit={point:V;local:V;reason:string;snap?:PointSnap};
export function worldWorkplane(name:string):Frame{
 const origin:V=[0,0,0];if(name==='XZ')return frame(origin,[1,0,0],[0,0,1]);if(name==='YZ')return frame(origin,[0,1,0],[0,0,1]);return frame(origin,[1,0,0],[0,1,0])
}
export function localCoordinates(f:Frame,p:V):V{const v=sub(p,f.origin);return [dot(v,f.x),dot(v,f.y),dot(v,f.z)]}
export function worldCoordinates(f:Frame,p:V):V{return add(f.origin,add(add(mul(f.x,p[0]),mul(f.y,p[1])),mul(f.z,p[2])))}
export function constrainLocal(local:V,anchor:V,axis:AxisLock,gridStep=0):V{
 if(!local.every(Number.isFinite)||!anchor.every(Number.isFinite)||!Number.isFinite(gridStep)||gridStep<0)throw Error('Use finite local coordinates and nonnegative grid spacing');
 const q:V=[gridStep?Math.round(local[0]/gridStep)*gridStep:local[0],gridStep?Math.round(local[1]/gridStep)*gridStep:local[1],0];
 if(axis==='U')q[1]=anchor[1];if(axis==='V')q[0]=anchor[0];return q
}
export function allowedSnap(local:V,anchor:V,axis:AxisLock){
 if(axis==='none')return true;return Math.abs(local[2])<1e-7&&Math.abs(axis==='U'?local[1]-anchor[1]:local[0]-anchor[0])<1e-7
}
export function snapParameters(def:CurveDefinition):{parameter:number;kind:'endpoint'|'midpoint'}[]{
 if(def.type==='line')return [{parameter:0,kind:'endpoint'},{parameter:.5,kind:'midpoint'},{parameter:1,kind:'endpoint'}];
 if(def.type==='polyline'){
  const p=[...def.vertices,...(def.closed?[def.vertices[0]]:[])],dist=p.slice(1).map((q,i)=>length(sub(q,p[i]))),total=dist.reduce((a,b)=>a+b,0);if(total<=1e-8)return [];
  let at=0;const out:{parameter:number;kind:'endpoint'|'midpoint'}[]=[{parameter:0,kind:'endpoint'}];
  for(const d of dist){if(d<=1e-8)continue;out.push({parameter:(at+d/2)/total,kind:'midpoint'});at+=d;out.push({parameter:Math.min(1,at/total),kind:'endpoint'})}return out
 }
 return [{parameter:0,kind:'endpoint'},{parameter:1,kind:'endpoint'}]
}
export function closestSnap<T>(snaps:PointSnap[],screen:(p:V)=>T|undefined,distance:(p:T)=>number,config:PointPlacement,threshold=12){
 if(!config.objectSnap)return;
 const ranked=snaps.flatMap((s,index)=>{const projected=screen(s.point),local=localCoordinates(config.frame,s.point);if(projected===undefined||!allowedSnap(local,config.anchor,config.axis))return [];const d=distance(projected);return d<=threshold?[{snap:s,local,d,index}]:[]});
 ranked.sort((a,b)=>Math.abs(a.d-b.d)>.4?a.d-b.d:Number(!!b.snap.preferred)-Number(!!a.snap.preferred)||(a.snap.kind==='point'?0:a.snap.kind==='endpoint'?1:2)-(b.snap.kind==='point'?0:b.snap.kind==='endpoint'?1:2)||Number(!!b.snap.visible)-Number(!!a.snap.visible)||a.index-b.index);
 return ranked[0]
}
export function snapReason(s:PointSnap,local:V){return (s.kind==='point'?'Point':s.kind==='endpoint'?'Endpoint':'Segment midpoint')+' · '+s.reference+(s.parameter!==undefined?' @ '+Number(s.parameter.toFixed(6)):'')+' · associative'+(Math.abs(local[2])>1e-7?' · off plane (not projected)':'')}
export function fixedPlacement(config:PointPlacement,point:V):PlacementHit{
 const local=constrainLocal(localCoordinates(config.frame,point),config.anchor,config.axis,config.gridStep);
 return {point:worldCoordinates(config.frame,local),local,reason:'Fixed '+(config.axis!=='none'?config.axis+' axis':config.gridStep?'grid':'workplane')+' point'}
}

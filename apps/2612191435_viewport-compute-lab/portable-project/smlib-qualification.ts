// Qualification only: native handles never leave these synchronous scopes.
import * as cad from '@classcad/smlibwasm';
import type {Primitive,V,Value} from './core.ts';
const mm=1000;
export const metres=(p:cad.Vector):V=>p.toArray().map(x=>x/mm) as V;
const bounds=(s:cad.Shape)=>{const box=s.bbox();return [metres(box.min),metres(box.max)]};
export function edgePreview(edge:cad.Edge,count=32):Primitive[]{
 return [{type:'line',points:Array.from({length:count+1},(_,i)=>metres(edge.pointAt(i/count)))}];
}
export function facePreview(shape:cad.Shell|cad.Face,tolerance=.001):Primitive[]{
 const mesh=shape.mesh(tolerance*mm,.25);
 try{
  const p=Array.from({length:mesh.vertices.length/3},(_,i)=>Array.from(mesh.vertices.slice(3*i,3*i+3),v=>v/mm) as V);
  const triangles:Array<Primitive>=Array.from({length:mesh.triangles.length/3},(_,i)=>({type:'triangle',points:Array.from(mesh.triangles.slice(3*i,3*i+3),v=>p[v]),shaded:true,showEdges:false}));
  if(triangles.some(t=>t.points.some(p=>!p||!p.every(Number.isFinite))))throw Error('Invalid native tessellation');
  return [...triangles,...shape.edges().flatMap(e=>edgePreview(e))];
 }finally{mesh.dispose()}
}
export function nativeLine(width:number):Value{
 if(!Number.isFinite(width)||width<=0)throw Error('Positive width required');
 return cad.scope(()=>{const edge=cad.Line([0,0,0],[width*mm,0,0]);return {kind:'native-curve-study',geometry:edgePreview(edge),properties:{engine:cad.version,units:'m',length:edge.length/mm,bounds:bounds(edge)}}});
}
export function nativeFace(width:number,height:number):Value{
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Positive dimensions required');
 return cad.scope(()=>{const face=cad.Rectangle(width*mm,height*mm);return {kind:'native-face-study',geometry:facePreview(face),properties:{engine:cad.version,units:'m',area:face.area/mm**2,bounds:bounds(face)}}});
}

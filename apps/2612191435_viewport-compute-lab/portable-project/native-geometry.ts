import type * as cad from '@classcad/smlibwasm';
import type {Primitive,V} from './core.ts';
import type {NativeCurveStudy,NativeSurfaceStudy} from './native-study.ts';
const mm=1000;
export const metres=(p:cad.Vector):V=>p.toArray().map(x=>x/mm) as V;
export function edgePreview(edge:cad.Edge,count=32):Primitive[]{
 return [{type:'line',points:Array.from({length:count+1},(_,i)=>metres(edge.pointAt(i/count)))}];
}
export function facePreview(shape:cad.Shell|cad.Face,tolerance=.005,angleDegrees=5):Primitive[]{
 const mesh=shape.mesh(tolerance*mm,angleDegrees);
 try{
  const p=Array.from({length:mesh.vertices.length/3},(_,i)=>Array.from(mesh.vertices.slice(3*i,3*i+3),v=>v/mm) as V);
  if(mesh.triangles.length%3||mesh.vertices.length%3||!Array.from(mesh.triangleNormals).every(Number.isFinite))throw Error('Invalid mesh normals/indices');
  const triangles:Array<Primitive>=Array.from({length:mesh.triangles.length/3},(_,i)=>({type:'triangle',points:Array.from(mesh.triangles.slice(3*i,3*i+3),v=>p[v]),shaded:true,showEdges:false}));
  if(triangles.some(t=>t.points.some(p=>!p||!p.every(Number.isFinite))))throw Error('Invalid native tessellation');
  return [...triangles,...shape.edges().flatMap(e=>edgePreview(e))];
 }finally{mesh.dispose()}
}
export function curveData(edge:cad.Edge):NativeCurveStudy{
 const n=edge.nurbs();return {type:'nurbs-curve',degree:n.degree,knots:[...n.knots],points:n.points.map(metres),weights:n.weights?[...n.weights]:null};
}
export function surfaceData(face:cad.Face):NativeSurfaceStudy{
 const n=face.nurbs();return {type:'nurbs-surface',degrees:[...n.degrees],knots:[[...n.knots[0]],[...n.knots[1]]],points:n.points.map(row=>row.map(metres)),weights:n.weights?n.weights.map(row=>[...row]):null};
}

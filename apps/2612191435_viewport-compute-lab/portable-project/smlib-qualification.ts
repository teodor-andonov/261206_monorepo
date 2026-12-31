// Qualification only: native handles never leave these synchronous scopes.
import * as cad from '@classcad/smlibwasm';
import type {Primitive,V,Value} from './core.ts';
import type {NativeCurveStudy,NativeSurfaceStudy,NativeStudy,NativeStudyValue} from './native-study.ts';
import type {RhinoMember} from './rhino-reference.ts';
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

export function curveData(edge:cad.Edge):NativeCurveStudy{
 const n=edge.nurbs();return {type:'nurbs-curve',degree:n.degree,knots:[...n.knots],points:n.points.map(metres),weights:n.weights?[...n.weights]:null};
}
export function surfaceData(face:cad.Face):NativeSurfaceStudy{
 const n=face.nurbs();return {type:'nurbs-surface',degrees:[...n.degrees],knots:[[...n.knots[0]],[...n.knots[1]]],points:n.points.map(row=>row.map(metres)),weights:n.weights?n.weights.map(row=>[...row]):null};
}
const scaled=(p:V)=>p.map(v=>v*mm) as V;
export function evaluateNativeStudy(study:NativeStudy,properties:Record<string,unknown>={}):NativeStudyValue{
 return cad.scope(()=>{
  if(study.type==='nurbs-curve'){
   const edge=cad.Edge.fromNurbs({...study,points:study.points.map(scaled)});
   return {kind:'native-curve-study',nativeStudy:curveData(edge),geometry:edgePreview(edge),properties:{...properties,engine:cad.version,units:'m',length:edge.length/mm,bounds:bounds(edge)}};
  }
  const shell=cad.Shell.fromNurbs({...study,points:study.points.map(row=>row.map(scaled))}),faces=shell.faces();
  if(faces.length!==1)throw Error('Expected one untrimmed surface');
  return {kind:'native-face-study',nativeStudy:surfaceData(faces[0]),geometry:facePreview(shell),properties:{...properties,engine:cad.version,units:'m',area:shell.area/mm**2,bounds:bounds(shell)}};
 });
}
export function importNativeStudy(member:RhinoMember):NativeStudyValue{
 if(!member.nativeStudy)throw Error('No qualified native study conversion; preserve original reference');
 return evaluateNativeStudy(member.nativeStudy,{name:member.properties.name,layer:member.properties.layer,rhino:{...member.properties}});
}
export function weightedCurve():NativeStudyValue{
 return evaluateNativeStudy({type:'nurbs-curve',degree:2,knots:[2,2,2,5,5,5],points:[[1,0,0],[1,1,0],[0,1,0]],weights:[1,Math.SQRT1_2,1]},{name:'Weighted quarter circle',layer:'Qualification::Curves',userText:{role:'weighted curve'}});
}
export function weightedSurface():NativeStudyValue{
 return evaluateNativeStudy({type:'nurbs-surface',degrees:[2,1],knots:[[2,2,2,5,5,5],[-1,-1,3,3]],points:[[[0,0,0],[0,2,0]],[[1,0,.2],[1,2,.9]],[[3,0,0],[3,2,.5]]],weights:[[1,1.3],[.8,1.1],[1,1.2]]},{name:'Asymmetric weighted surface',layer:'Qualification::Surfaces',userText:{role:'weighted surface'}});
}

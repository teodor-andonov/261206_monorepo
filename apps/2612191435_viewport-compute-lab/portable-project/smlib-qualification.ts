// Qualification only: native handles never leave these synchronous scopes.
import * as cad from '@classcad/smlibwasm';
import type {Primitive,V,Value} from './core.ts';
import type {NativeCurveStudy,NativeSurfaceStudy,NativeStudy,NativeStudyValue} from './native-study.ts';
import type {RhinoMember} from './rhino-reference.ts';
import {canopyStep} from './qualification-canopy.ts';
const mm=1000;
export const metres=(p:cad.Vector):V=>p.toArray().map(x=>x/mm) as V;
const bounds=(s:cad.Shape)=>{const box=s.bbox();return [metres(box.min),metres(box.max)]};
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

const pointDistance=(a:cad.Vector,b:cad.Vector)=>a.sub(b).length/mm;
const radians=(a:cad.Vector,b:cad.Vector)=>Math.acos(Math.max(-1,Math.min(1,a.dot(b))));
export function nativeLoftStudy(mode='smooth',station=3,direction='aligned',quality='coarse'):Value{
 if(!['smooth','ruled'].includes(mode)||station<=0||station>=6||!Number.isFinite(station)||!['aligned','reverse-corrected','reverse-raw'].includes(direction))throw Error('Unsupported loft study options');
 return cad.scope(()=>{
  const sections=[0,station,6].map((y,i)=>cad.Bezier([[0,y*mm,0],[2*mm,y*mm,(i===1?2:1)*mm],[4*mm,y*mm,(i===1?2:1)*mm],[6*mm,y*mm,0]]));
  if(direction!=='aligned')sections[1]=sections[1].reversed();
  if(direction==='reverse-corrected')sections[1]=sections[1].reversed();
  const shell=cad.loft(sections,{smooth:mode==='smooth',ruled:mode==='ruled'});if(!(shell instanceof cad.Shell))throw Error('Expected an open shell');
  const faces=shell.faces(),mid=sections[1].pointAt(.5);
  const sectionResidual=Math.max(...sections.flatMap(edge=>Array.from({length:9},(_,i)=>Math.min(...faces.map(face=>pointDistance(face.closestPoint(edge.pointAt(i/8)),edge.pointAt(i/8)))))));
  const middleUV=faces[0].uvAt(mid);
  let normalGap:number;
  if(faces.length===1){const face=faces[0],u=middleUV[0];normalGap=radians(face.normalAt(face.positionAt(u-.00001,.5)),face.normalAt(face.positionAt(u+.00001,.5)))}
  else normalGap=radians(faces[0].normalAt(mid),faces[1].normalAt(mid));
  const coarse=quality==='coarse',geometry=facePreview(shell,coarse?.025:.005,coarse?15:5);
  const properties={name:mode+' loft',layer:'Qualification::Loft',mode,station,direction,quality,faceCount:faces.length,area:shell.area/mm**2,sectionResidual,normalGapRadians:normalGap,middleUV,domains:faces.map(f=>f.nurbs().knots.map(k=>[k[0],k.at(-1)])),triangleCount:geometry.filter(p=>p.type==='triangle').length,middle:metres(mid),sectionStart:metres(faces[0].positionAt(middleUV[0],0)),kernelProblems:shell.check().length};
  // Face.nurbs() returns the whole underlying surface, not trims. Qualify only
  // the known, single untrimmed smooth loft (reconstruct and compare domain, area and orientation).
  if(mode==='smooth'&&direction!=='reverse-raw'&&faces.length===1){
   const data=faces[0].nurbs(),copy=cad.Shell.fromNurbs(data),face=copy.faces()[0];
   const sameArea=Math.abs(copy.area-shell.area)/Math.max(1,shell.area)<1e-9;
   const sameShape=[0,.3,1].every(u=>[0,.5,1].every(v=>pointDistance(face.positionAt(u,v),faces[0].positionAt(u,v))<1e-8));
   const sameNormal=face.normalAt(face.positionAt(.5,.5)).dot(faces[0].normalAt(faces[0].positionAt(.5,.5)))>.999999;
   if(sameArea&&sameShape&&sameNormal)return {kind:'native-face-study',nativeStudy:surfaceData(faces[0]),geometry,properties};
  }
  return {kind:'native-loft-study',geometry,properties:{...properties,exchange:'Native 3DM not qualified for this configuration'}};
 });
}
export function nativeSplitStudy(x=.1,quality='coarse',reverse=false):Value{
 if(!Number.isFinite(x))throw Error('Finite cutter location required');
 return cad.scope(()=>{
  const base=cad.fromStep(canopyStep);if(!(base instanceof cad.Shell||base instanceof cad.Part))throw Error('Expected trimmed canopy sheet');
  const face=base.faces()[0],guide=cad.Line([x*mm,-10,-10],[x*mm,160,-10]),cutter=cad.extrude(reverse?guide.reversed():guide,31,{direction:[0,0,1]});
  const cuts=base.intersectionCurves(cutter),ends=cuts.flatMap(e=>[e.start.y,e.end.y]).sort((a,b)=>a-b).map(y=>y/mm);
  if(cuts.length!==2)return {kind:'native-split-study',geometry:facePreview(face,.001,10),properties:{x,status:'No supported interior split',cutCount:cuts.length,ends,area:face.area/mm**2}};
  const cells=face.split(cuts);if(cells.length!==2)return {kind:'native-split-study',geometry:facePreview(face,.001,10),properties:{x,status:'Unsupported split result',cutCount:cuts.length,ends,cellCount:cells.length}};
  const sourceArea=face.area/mm**2,area=cells.reduce((a,c)=>a+c.area/mm**2,0);
  const sumLengths=(edges:cad.Edge[])=>edges.reduce((a,e)=>a+e.length/mm,0);
  const boundaryResidual=Math.abs(sumLengths(cells.flatMap(c=>c.edges()))-sumLengths(face.edges())-2*sumLengths(cuts));
  const dot=Math.min(...cells.map(c=>c.normalAt(c.center()).dot(face.normalAt(c.center()))));
  const sheets=cells.map(c=>c.toShell()),step=cad.toStep(sheets),readBack=cad.fromStepModel(step,{strict:true});
  const roundTripArea=readBack.bodies.reduce((sum,b)=>sum+b.area/mm**2,0);
  return {kind:'collection',members:Array.from(cells).map((c,i)=>({id:'piece'+i,kind:'native-trimmed-study',geometry:facePreview(c,quality==='coarse'?.001:.00025,quality==='coarse'?10:5),properties:{area:c.area/mm**2,exchange:'STEP verified; native 3DM trims unsupported'},source:'canopy synthetic STEP'})),geometry:Array.from(cuts).flatMap(e=>edgePreview(e)),properties:{x,status:'split',cutCount:cuts.length,ends,lengths:cuts.map(e=>e.length/mm),cellCount:cells.length,edgeCounts:cells.map(c=>c.edges().length),loopCounts:cells.map(c=>c.wires().length),sourceArea,area,boundaryResidual,normalDot:dot,roundTripArea,roundTripCount:readBack.bodies.length,exchange:'Native STEP; 3DM trim codec restricted'}};
 });
}

// 24 independently evaluated native cell faces for the lifetime gate.
// Timings belong to the benchmark output, not model parameters.
export function nativeGridStudy(width=6,columns=12,rows=2):Value{
 if(width<=0||!Number.isFinite(width)||!Number.isInteger(columns)||!Number.isInteger(rows)||columns*rows>24||columns<1||rows<1)throw Error('Qualification grid requires 1–24 positive cells');
 let constructionMs=0,tessellationMs=0;
 const members=Array.from({length:columns*rows},(_,i)=>cad.scope(()=>{
  const started=performance.now();
  const cell=cad.Rectangle(width*mm/columns,2000).translate([((i%columns)+.5)*width*mm/columns,(Math.floor(i/columns)+.5)*2000,0]);
  const area=cell.area/mm**2;constructionMs+=performance.now()-started;
  const meshing=performance.now(),geometry=facePreview(cell,.025,15);tessellationMs+=performance.now()-meshing;
  return {id:'cell'+i,kind:'native-cell-study',geometry,properties:{area}};
 }));
 return {kind:'collection',members,properties:{count:members.length,area:members.reduce((sum,m)=>sum+m.properties.area,0),constructionMs,tessellationMs}};
}

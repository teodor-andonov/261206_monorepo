import * as cad from '@classcad/smlibwasm';
import {definedCurve,installCurveEngine,installSurfaceEngine,curveDefinition,mul,type Point,type V,type Curve,type Surface,type Value,type Member} from './core.ts';
import type {NativeCurveStudy,NativeSurfaceStudy} from './native-study.ts';
import {canopyStep} from './qualification-canopy.ts';
import {metres,edgePreview,facePreview,curveData,surfaceData} from './native-geometry.ts';

const mm=1000;
const scaled=(p:V)=>mul(p,mm);
const edgeOf=(def:NativeCurveStudy)=>cad.Edge.fromNurbs({...def,points:def.points.map(scaled)});

// SMLib edge fractions run along arc length. Keep all native handles inside scope.
installCurveEngine({
 sample:(def,t)=>cad.scope(()=>metres(edgeOf(def).pointAt(t))),
 derivative:(def,t)=>cad.scope(()=>{const e=edgeOf(def);return mul(metres(e.tangentAt(t)),e.length)}),
 length:def=>cad.scope(()=>edgeOf(def).length/mm)
});

export function nurbsCurve(controls:Point[],degree=2,knots:number[]=[],weights:number[]=[]){
 const count=controls.length;
 if(![2,3].includes(degree)||count<=degree||count>64)throw Error('Use degree 2 or 3 and degree + 1 to 64 controls');
 const points=controls.map(({p})=>{
  if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))throw Error('Finite control points required');
  return [...p] as V;
 });
 if(points.some((p,i)=>i&&p.every((x,j)=>x===points[i-1][j]))||points[0].every((x,j)=>x===points.at(-1)![j]))throw Error('Use distinct adjacent controls and open endpoints');
 if(!Array.isArray(weights)||weights.length&&(weights.length!==count||weights.some(w=>!Number.isFinite(w)||w<=0)))throw Error('Provide one positive weight per control or []');
 if(!Array.isArray(knots))throw Error('Expected a full knot array');
 if(!knots.length)knots=Array.from({length:count+degree+1},(_,i)=>Math.min(1,Math.max(0,(i-degree)/(count-degree))));
 if(knots.length!==count+degree+1||knots.some((x,i)=>!Number.isFinite(x)||(i<=degree?x!==knots[0]:i>count?x!==knots[count]:x<=knots[i-1])))throw Error('Use full clamped knots with strictly increasing interior values');
 return definedCurve({type:'nurbs-curve',points,degree,knots:[...knots],weights:weights.length?[...weights]:null},'NURBS control points');
}

function shellOf(def:NativeSurfaceStudy){
 return cad.Shell.fromNurbs({...def,points:def.points.map(row=>row.map(scaled))});
}
// positionAt accepts normalized fractions of the native face parameter box.
installSurfaceEngine({
 position:(def,u,v)=>cad.scope(()=>metres(shellOf(def).faces()[0].positionAt(u,v))),
 preview:def=>cad.scope(()=>facePreview(shellOf(def)))
});

export function smoothLoft(sections:Curve[],reverse=[false,false,false],quality='coarse'):Surface{
 if(sections.length!==3||!Array.isArray(reverse)||reverse.length!==3||reverse.some(x=>typeof x!=='boolean'))throw Error('Provide three ordered sections and three reversal flags');
 if(!['coarse','fine'].includes(quality))throw Error('Choose coarse or fine preview');
 return cad.scope(()=>{
  const edges=sections.map((section,i)=>{
   const def=curveDefinition(section);
   if(def.type!=='bezier'||def.controls.length!==4)throw Error('Only open cubic Bézier sections are qualified. Closed seams and refitting are unsupported.');
   const edge=cad.Bezier(def.controls.map(scaled));
   return reverse[i]?edge.reversed():edge;
  });
  const chord=(e:cad.Edge)=>e.end.sub(e.start);
  if(edges.some(e=>chord(e).dot(chord(edges[0]))<=0))throw Error('Inconsistent section directions. Correct the reversal flags.');
  const shell=cad.loft(edges,{smooth:true,ruled:false});
  if(!(shell instanceof cad.Shell)||shell.faces().length!==1||shell.check().length)throw Error('Expected one valid open smooth face');
  const face=shell.faces()[0],definition=surfaceData(face),copy=shellOf(definition),other=copy.faces()[0];
  const distance=(a:cad.Vector,b:cad.Vector)=>a.sub(b).length/mm;
  const sectionResidual=Math.max(...edges.flatMap(edge=>Array.from({length:9},(_,i)=>{
   const p=edge.pointAt(i/8);return distance(face.closestPoint(p),p);
  })));
  const [u,v]=face.uvAt(edges[1].pointAt(.5));
  const normal=(u:number)=>face.normalAt(face.positionAt(u,v));
  const normalGapRadians=Math.acos(Math.max(-1,Math.min(1,normal(u-1e-5).dot(normal(u+1e-5)))));
  if(!(sectionResidual<1e-8&&u>1e-5&&u<1-1e-5&&normalGapRadians<1e-4))throw Error('Section fit or tangent agreement outside qualified tolerance');
  if(copy.faces().length!==1||Math.abs(copy.area-shell.area)>shell.area*1e-9||[0,.3,1].some(a=>[0,.5,1].some(b=>distance(face.positionAt(a,b),other.positionAt(a,b))>1e-8))||normal(u).dot(other.normalAt(other.positionAt(u,v)))<.999999)throw Error('Loft cannot be represented by one oriented untrimmed surface');
  const fine=quality==='fine';
  return {kind:'surface',definition,geometry:facePreview(shell,fine?.005:.025,fine?5:15),properties:{method:'Smooth open loft',area:shell.area/mm**2,sectionResidual,normalGapRadians,continuity:'Tangent agreement sampled at middle section',middleUV:[u,v],domains:definition.knots.map(k=>[k[0],k.at(-1)])}};
 });
}

const trimExchange='Native 3DM trims unsupported. Keep the project source.';
function canopy(){
 const body=cad.fromStep(canopyStep);
 if(!(body instanceof cad.Shell||body instanceof cad.Part)||body.faces().length!==1||body.faces()[0].wires().length!==2)throw Error('Expected one canopy face with an opening');
 return body;
}
function trimmedFace(face:cad.Face){
 const geometry=facePreview(face,.001,10).filter(p=>p.type==='triangle');
 // These addresses describe this evaluated face only. No native topology ID survives.
 const members=Array.from(face.edges(),(edge,i)=>({
  id:'edge'+(i+1),kind:'trim-edge',geometry:edgePreview(edge),
  properties:{length:edge.length/mm,start:metres(edge.start),end:metres(edge.end),scope:'current face revision'}
 }));
 return {geometry,members,properties:{area:face.area/mm**2,loops:face.wires().length,edges:members.length,exchange:trimExchange}};
}
export function canopySheet(){
 return cad.scope(()=>({kind:'canopy-sheet' as const,...trimmedFace(canopy().faces()[0])}));
}

function verticalCuts(base:cad.Shell|cad.Part,x:number){
 const line=cad.Line([x*mm,-10,-10],[x*mm,160,-10]);
 const cutter=cad.extrude(line,31,{direction:[0,0,1]});
 return Array.from(base.intersectionCurves(cutter)).sort((a,b)=>a.center().y-b.center().y);
}
type Intersection=Value&{kind:'canopy-intersection';x:number;members:Member[];properties:{status:string;cutCount:number}};
export function intersectCanopy(sheet:Value,x=.1):Intersection{
 if(sheet.kind!=='canopy-sheet')throw Error('Only the trimmed canopy sheet is qualified for intersection');
 if(!Number.isFinite(x))throw Error('Finite cutter X required');
 return cad.scope(()=>{
  if(x<0||x>.2)return {kind:'canopy-intersection',x,members:[],properties:{status:'Cutter misses the canopy',cutCount:0}};
  const cuts=verticalCuts(canopy(),x);
  const result=(status:string,members:Member[]=[]):Intersection=>({kind:'canopy-intersection',x,members,properties:{status,cutCount:cuts.length}});
  if(!cuts.length)return result('Cutter misses the canopy');
  if(x!==.1||cuts.length!==2)return result('Unsupported or ambiguous cut. Use the qualified center plane at X = 0.1 m.');
  const members=cuts.map((edge,i)=>{
   const def=curveData(edge),copy=edgeOf(def);
   if([0,.5,1].some(t=>copy.pointAt(t).sub(edge.pointAt(t)).length/mm>1e-8))throw Error('Intersection trim does not match the returned curve');
   const curve=definedCurve(def,'Native intersection');
   return {...curve,id:i?'north':'south',geometry:curve.geometry!,properties:curve.properties!};
  });
  return result('Two bounded intersections',members);
 });
}

export function splitCanopy(intersection:Intersection):Value{
 if(intersection?.kind!=='canopy-intersection')throw Error('Use a canopy intersection');
 const unresolved=(reason:string)=>({kind:'collection',members:[],properties:{status:'Unresolved split: '+reason}});
 if(intersection.x!==.1||intersection.members.length!==2)return unresolved(intersection.properties.status);
 return cad.scope(()=>{
  // Rebuild from the same recipe to keep the cut and target in one native scope.
  const base=canopy(),face=base.faces()[0],cuts=verticalCuts(base,intersection.x);
  if(cuts.length!==2)return unresolved('Expected two bounded cuts');
  const cells=Array.from(face.split(cuts)).sort((a,b)=>a.center().x-b.center().x);
  if(cells.length!==2||cells.some(c=>c.wires().length!==1))return unresolved('Expected two single-loop faces');
  const sourceArea=face.area/mm**2,area=cells.reduce((sum,c)=>sum+c.area/mm**2,0);
  const perimeter=(edges:cad.Edge[])=>edges.reduce((sum,e)=>sum+e.length/mm,0);
  const boundaryResidual=Math.abs(perimeter(cells.flatMap(c=>c.edges()))-perimeter(face.edges())-2*perimeter(cuts));
  const normalDot=Math.min(...cells.map(c=>c.normalAt(c.center()).dot(face.normalAt(c.center()))));
  if(!(Math.abs(area-sourceArea)<1e-8&&boundaryResidual<1e-7&&normalDot>.999999))return unresolved('Trim area, perimeter or orientation failed');
  return {kind:'collection',members:cells.map((cell,i)=>({id:i?'east':'west',kind:'trimmed-face',...trimmedFace(cell)})),
   properties:{status:'Split',sourceArea,area,boundaryResidual,normalDot,exchange:trimExchange}};
 });
}

// Small, browser-independent computational runtime. No DOM or app imports.
export type V = [number, number, number];
export type Quad = [V,V,V,V];
export type Primitive = {type:'point'|'line'|'triangle'|'quad';points:V[];color?:number;opacity?:number;shaded?:boolean;showEdges?:boolean};
export type Member = {access?:string|number;id:string;kind:string;geometry:Primitive[];properties:Record<string,unknown>;source?:string;members?:Member[]};
export type Value = {kind:string;geometry?:Primitive[];properties?:Record<string,unknown>;members?:Member[]};
// Keys are arrays of explicit local identifiers; a slash inside an ID is not a hierarchy separator.
export type MemberPath=string[];
export type MemberEntry={member:Member;path:MemberPath};
export const pathKey=(path:MemberPath)=>JSON.stringify(path);
export function keyPath(key:string):MemberPath{try{const a=JSON.parse(key);if(Array.isArray(a)&&a.every(x=>typeof x==='string'))return a}catch{}return [key]}
export function containsPath(parent:MemberPath,child:MemberPath){return parent.length<=child.length&&parent.every((x,i)=>x===child[i])}
export function memberAt(root:Value|Member,path:MemberPath):Member|undefined{
 let current:Value|Member=root;for(const id of path){const found=current.members?.find(x=>x.id===id);if(!found)return;current=found}return path.length?current as Member:undefined;
}
export function memberEntries(root:Value|Member,prefix:MemberPath=[],ancestors:ReadonlySet<Value|Member>=new Set()):MemberEntry[]{
 if(ancestors.has(root))throw Error("Cyclic assembly containment");const next=new Set(ancestors);next.add(root);
 const out:MemberEntry[]=[];const seen=new Set<string>();for(const member of root.members??[]){
  if(seen.has(member.id))throw Error('Duplicate member key: '+member.id);seen.add(member.id);
  const path=[...prefix,member.id];out.push({member,path},...memberEntries(member,path,next));
 }return out;
}
export type MemberSelection=Value&{kind:'selection';target:Value;paths:MemberPath[]};
export function isMemberSelection(v:Value):v is MemberSelection{return v.kind==='selection'&&'target' in v&&'paths' in v}
export function selectionEntries(v:MemberSelection):MemberEntry[]{
 const paths=v.paths.filter((p,i)=>!v.paths.some((q,j)=>i!==j&&q.length<p.length&&containsPath(q,p)));
 return paths.flatMap(path=>{const member=memberAt(v.target,path);return member?[{member,path}]:[]});
}
export function hasGeometry(v:Value|Member):boolean{
 if(isMemberSelection(v))return selectionEntries(v).some(({member})=>hasGeometry(member));
 return !!v.geometry?.length||!!v.members?.some(hasGeometry);
}
export type Point = Value & {kind:'point';p:V};
import type {NativeCurveStudy,NativeSurfaceStudy} from './native-study.ts';
type CurveEngine={
 sample:(def:NativeCurveStudy,t:number)=>V;
 derivative:(def:NativeCurveStudy,t:number)=>V;
 length:(def:NativeCurveStudy)=>number;
};
let native:CurveEngine;
export function installCurveEngine(engine:CurveEngine){native=engine}
export type CurveDefinition =
 | NativeCurveStudy
 | {readonly type:'line';readonly start:V;readonly end:V}
 | {readonly type:'polyline';readonly vertices:readonly V[];readonly closed:boolean}
 | {readonly type:'bezier';readonly controls:readonly V[]}
 | {readonly type:'spline';readonly fit:readonly V[]}
 | {readonly type:'pieces';readonly segments:readonly CurveDefinition[];readonly breaks:readonly number[];readonly closed:boolean}
 | {readonly type:'arc';readonly origin:V;readonly x:V;readonly y:V;readonly radius:number;readonly start:number;readonly sweep:number};
export type Curve = Value & {kind:'curve';points:V[];definition?:CurveDefinition};
export const curveTolerance=1e-8;
export type Frame={origin:V;x:V;y:V;z:V};
export type Plane = Value & {kind:'plane';p:V;axis:'XY'|'XZ'|'YZ'|'oriented';frame:Frame;width:number;height:number};
type SurfaceEngine={
 position:(def:NativeSurfaceStudy,u:number,v:number)=>V;
 preview:(def:NativeSurfaceStudy)=>Primitive[];
};
let nativeSurface:SurfaceEngine;
export function installSurfaceEngine(engine:SurfaceEngine){nativeSurface=engine}
export type SurfaceDefinition=
 | NativeSurfaceStudy
 | BoundaryDefinition
 | {readonly type:'plane';readonly frame:Frame;readonly width:number;readonly height:number}
 | {readonly type:'loft';readonly sections:readonly CurveDefinition[];readonly stations:readonly number[]}
 | {readonly type:'coons';readonly bottom:CurveDefinition;readonly right:CurveDefinition;readonly top:CurveDefinition;readonly left:CurveDefinition}
 | {readonly type:'extrusion';readonly profile:CurveDefinition;readonly displacement:V};
export type Surface=Value&{kind:'surface';definition?:SurfaceDefinition};
export type Loft=Surface&{lower:Curve;upper:Curve;sections?:Curve[]};
export type SurfaceInput=Surface|Plane;
export type Guide={id:string;at:number};
export type Cell=Member&{corners:Quad;normal:V;faceNormal?:V;surfacePoint?:V;surfaceFrame?:Frame;uv?:{u0:number;u1:number;v0:number;v1:number}};
export type Grid=Omit<Value,'members'>&{kind:'collection';members:Cell[]};
export type Port={label:string;kind:'number'|'string'|'reference'|'json'|'references'|'placements'|'guides'|'objects'|'memberKeys';accept?:string[];collectionOf?:string[];options?:string[];default?:number|string|object;ordered?:boolean;orderMatters?:boolean;repeat?:boolean;minItems?:number;perReference?:'corner'|'edge'};
export type HandleMode='point'|'vector'|'length'|'radius'|'planeWidth'|'planeHeight'|'frameOffsetX'|'frameOffsetY';
export type Command={name:string;native?:boolean;label:string;category:string;icon?:string;ports:Port[];memberOverride?:{argument:number;property:string;label:string};handle?:'point'|'vector';handles?:{label:string;mode:HandleMode;argument:number}[];inputHandles?:{argument:number;value:string;modes?:HandleMode[]};replaceDisplayArgument?:number;orderedHandles?:{argument:number;label:string}};
export const add=(a:V,b:V):V=>a.map((n,i)=>n+b[i]) as V;
export const sub=(a:V,b:V):V=>a.map((n,i)=>n-b[i]) as V;
export const mul=(a:V,s:number):V=>a.map(n=>n*s) as V;
export const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const dot=(a:V,b:V)=>a.reduce((n,x,i)=>n+x*b[i],0);
export const length=(a:V)=>Math.hypot(...a);
export const unit=(a:V):V=>{const n=length(a);if(n<1e-9)throw Error('Degenerate geometry');return mul(a,1/n)};
const mix=(a:V,b:V,t:number)=>add(mul(a,1-t),mul(b,t));
function positive(n:number){if(!Number.isFinite(n)||n<=0)throw Error('Expected positive finite dimension');return n}
export function point(x:number,y:number,z:number):Point{
 if(![x,y,z].every(Number.isFinite))throw Error('Invalid point');
 const p:V=[x,y,z];return {kind:'point',p,geometry:[{type:'point',points:[p]}],properties:{x,y,z}};
}
const copyPoint=(p:V):V=>{if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))throw Error('Expected finite XYZ point');return [...p]};
type PathDefinition=Extract<CurveDefinition,{type:'line'|'polyline'}>;
function pathVertices(def:PathDefinition):V[]{return def.type==='line'?[def.start,def.end]:[...def.vertices,...(def.closed?[def.vertices[0]]:[])]}
function pathLength(points:V[]){return points.slice(1).reduce((sum,p,i)=>sum+length(sub(p,points[i])),0)}
export function normalizedParameter(t:number){if(!Number.isFinite(t)||t< -1e-9||t>1+1e-9)throw Error('Curve parameter must lie in [0, 1]');return Math.max(0,Math.min(1,t))}
export function curveDefinition(c:Curve):CurveDefinition{
 if(c.definition)return c.definition;
 // Old project-authored sampled curves remain consumable as explicit polylines.
 const vertices=c.points?.map(copyPoint);if(!vertices||vertices.length<2||vertices.slice(1).some((p,i)=>length(sub(p,vertices[i]))<=curveTolerance))throw Error('Expected curve definition or valid legacy polyline');
 return {type:'polyline',vertices,closed:false}
}
function casteljau(points:readonly V[],t:number):V{
 let work=points.map(copyPoint);while(work.length>1)work=work.slice(1).map((p,i)=>mix(work[i],p,t));return work[0]
}
function splineSegment(fit:readonly V[],t:number){
 const n=fit.length-1,at=t*n,i=Math.min(n-1,Math.floor(at)),u=at-i;
 const p=fit[i],q=fit[i+1],m=i===0?sub(q,p):mul(sub(q,fit[i-1]),.5),k=i+1===n?sub(q,p):mul(sub(fit[i+2],p),.5);
 return {n,u,p,q,m,k}
}
function pathSegment(points:V[],t:number){
 const total=pathLength(points),distance=total*t;let previous=0;
 for(let i=1;i<points.length;i++){const segment=length(sub(points[i],points[i-1]));if(distance<=previous+segment||i===points.length-1)return {a:points[i-1],b:points[i],u:Math.max(0,Math.min(1,(distance-previous)/segment)),total,i};previous+=segment}
 throw Error('Empty curve')
}
function pieceAt(def:Extract<CurveDefinition,{type:'pieces'}>,t:number){
 const next=def.breaks.findIndex(b=>b>t),i=next<0?def.segments.length-1:Math.max(0,next-1);
 const span=def.breaks[i+1]-def.breaks[i];return {i,span,u:Math.max(0,Math.min(1,(t-def.breaks[i])/span))};
}
function reversedDefinition(def:CurveDefinition):CurveDefinition{
 if(def.type==='nurbs-curve'){
  const sum=def.knots[0]+def.knots.at(-1)!;
  return {...def,points:[...def.points].reverse(),weights:def.weights?[...def.weights].reverse():null,knots:[...def.knots].reverse().map(x=>sum-x)}
 }
 if(def.type==='line')return {...def,start:def.end,end:def.start};
 if(def.type==='polyline')return {...def,vertices:def.closed?[def.vertices[0],...def.vertices.slice(1).reverse()]:[...def.vertices].reverse()};
 if(def.type==='bezier')return {...def,controls:[...def.controls].reverse()};
 if(def.type==='spline')return {...def,fit:[...def.fit].reverse()};
 if(def.type==='pieces')return {...def,segments:[...def.segments].reverse().map(reversedDefinition),breaks:[...def.breaks].reverse().map(t=>1-t)};
 return {...def,start:def.start+def.sweep,sweep:-def.sweep};
}
export function evaluateCurve(def:CurveDefinition,t:number):V{
 t=normalizedParameter(t);
 if(def.type==='nurbs-curve')return native.sample(def,t);
 if(def.type==='pieces'){const {i,u}=pieceAt(def,t);return evaluateCurve(def.segments[i],u)}
 if(def.type==='line')return mix(def.start,def.end,t);
 if(def.type==='polyline'){const {a,b,u}=pathSegment(pathVertices(def),t);return mix(a,b,u)}
 if(def.type==='bezier')return casteljau(def.controls,t);
 if(def.type==='arc'){const a=def.start+t*def.sweep;return add(def.origin,add(mul(def.x,def.radius*Math.cos(a)),mul(def.y,def.radius*Math.sin(a))))}
 const {u,p,q,m,k}=splineSegment(def.fit,t),u2=u*u,u3=u2*u;
 return add(add(mul(p,2*u3-3*u2+1),mul(m,u3-2*u2+u)),add(mul(q,-2*u3+3*u2),mul(k,u3-u2)))
}
// Derivative with respect to normalized parameter, not unit displacement.
// Polyline corners/seams deliberately do not invent a single tangent.
export function curveDerivative(def:CurveDefinition,t:number):V|undefined{
 t=normalizedParameter(t);
 if(def.type==='nurbs-curve')return native.derivative(def,t);
 if(def.type==='pieces'){
  const {i,u,span}=pieceAt(def,t),d=curveDerivative(def.segments[i],u);
  if(!d)return;
  const previous=u<=1e-9?(i>0?i-1:def.closed?def.segments.length-1:-1):u>=1-1e-9&&def.closed&&i===def.segments.length-1?0:-1;
  if(previous>=0){const other=curveDerivative(def.segments[previous],u<=1e-9?1:0);if(!other||length(other)<curveTolerance||length(d)<curveTolerance||dot(unit(other),unit(d))<1-1e-8)return}
  return mul(d,1/span)
 }
 if(def.type==='line')return sub(def.end,def.start);
 if(def.type==='polyline'){
  if(def.closed&&(t===0||t===1))return;
  const points=pathVertices(def),{a,b,u,total,i}=pathSegment(points,t);
  if((u<=1e-9&&i>1)||(u>=1-1e-9&&i<points.length-1))return;
  return mul(unit(sub(b,a)),total)
 }
 if(def.type==='bezier')return casteljau(def.controls.slice(1).map((p,i)=>mul(sub(p,def.controls[i]),def.controls.length-1)),t);
 if(def.type==='arc'){const a=def.start+t*def.sweep;return mul(add(mul(def.x,-Math.sin(a)),mul(def.y,Math.cos(a))),def.radius*def.sweep)}
 const {n,u,p,q,m,k}=splineSegment(def.fit,t),u2=u*u;
 return mul(add(add(mul(p,6*u2-6*u),mul(m,3*u2-4*u+1)),add(mul(q,-6*u2+6*u),mul(k,3*u2-2*u))),n)
}
export const curveLengthTolerance=1e-6;
export function curveLength(def:CurveDefinition,tolerance=curveLengthTolerance):number{
 if(!Number.isFinite(tolerance)||tolerance<=0)throw Error('Length tolerance must be positive');
 if(def.type==='nurbs-curve')return native.length(def);
 if(def.type==='pieces')return def.segments.reduce((sum,segment)=>sum+curveLength(segment,tolerance/def.segments.length),0);
 if(def.type==='line'||def.type==='polyline')return pathLength(pathVertices(def));
 if(def.type==='arc')return def.radius*Math.abs(def.sweep);
 const speed=(t:number)=>length(curveDerivative(def,t)!);
 const integrate=(a:number,b:number,fa:number,fm:number,fb:number,whole:number,tol:number,depth:number):number=>{
  const m=(a+b)/2,l=(a+m)/2,r=(m+b)/2,fl=speed(l),fr=speed(r);
  const left=(m-a)*(fa+4*fl+fm)/6,right=(b-m)*(fm+4*fr+fb)/6,delta=left+right-whole;
  if(depth===0||Math.abs(delta)<=15*tol)return left+right+delta/15;
  return integrate(a,m,fa,fl,fm,left,tol/2,depth-1)+integrate(m,b,fm,fr,fb,right,tol/2,depth-1)
 };
 const intervals=def.type==='spline'?def.fit.length-1:1;let sum=0;
 for(let i=0;i<intervals;i++){const a=i/intervals,b=(i+1)/intervals,fa=speed(a),fm=speed((a+b)/2),fb=speed(b);sum+=integrate(a,b,fa,fm,fb,(b-a)*(fa+4*fm+fb)/6,tolerance/intervals,18)}
 return sum
}
export type CurvePreviewQuality={tolerance?:number;maxSegments?:number};
export function tessellateCurve(def:CurveDefinition,quality:CurvePreviewQuality={}):V[]{
 if(def.type==='pieces')return def.segments.flatMap((segment,i)=>tessellateCurve(segment,quality).slice(i?1:0));
 if(def.type==='line'||def.type==='polyline')return pathVertices(def).map(copyPoint);
 const tolerance=quality.tolerance??.002,maxSegments=quality.maxSegments??512;
 if(!Number.isFinite(tolerance)||tolerance<=0||!Number.isInteger(maxSegments)||maxSegments<4||maxSegments>4096)throw Error('Use positive preview tolerance and 4-4096 maximum segments');
 // Refine a uniform preview until chord error at quarter/midpoint samples is small or cap is reached.
 let n=Math.min(maxSegments,def.type==='spline'?Math.max(16,4*(def.fit.length-1)):16);
 for(;;){
  const points=Array.from({length:n+1},(_,i)=>evaluateCurve(def,i/n));
  if(n>=maxSegments||points.slice(1).every((p,i)=>[.25,.5,.75].every(t=>length(sub(evaluateCurve(def,(i+t)/n),mix(points[i],p,t)))<=tolerance)))return points;
  n=Math.min(maxSegments,n*2)
 }
}
export function definedCurve(def:CurveDefinition,method:string=def.type,quality:CurvePreviewQuality={}):Curve{
 const points=tessellateCurve(def,quality),distance=curveLength(def);
 if(points.length<2||distance<=curveTolerance||((def.type==='line'||def.type==='polyline')&&points.slice(1).some((p,i)=>length(sub(p,points[i]))<=curveTolerance)))throw Error('Curve contains a zero-length segment');
 return {kind:'curve',definition:def,points,geometry:[{type:'line',points}],properties:{method,length:distance}}
}
export const line=(a:Point,b:Point):Curve=>definedCurve({type:'line',start:copyPoint(a.p),end:copyPoint(b.p)});
export function polyline(points:Point[],closure:'open'|'closed'='open'):Curve{
 if(!Array.isArray(points)||!['open','closed'].includes(closure)||points.length<(closure==='closed'?3:2))throw Error('Provide at least two ordered points (three for a closed polyline)');
 const vertices=points.map(p=>copyPoint(p.p));
 if(closure==='closed'&&length(sub(vertices[0],vertices.at(-1)!))<=curveTolerance)throw Error('Closed polyline closes automatically; do not repeat its first point');
 return definedCurve({type:'polyline',vertices,closed:closure==='closed'},'polyline '+closure)
}
// An absent corner is sharp; smooth is local quadratic rounding; a number
// is the requested circular radius in metres.
export type CornerMode='smooth'|number;
export function mixedCurve(points:Point[],closure:'open'|'closed'='open',corners:CornerMode[]=[]):Curve{
 const closed=closure==='closed',n=points.length;
 if(!['open','closed'].includes(closure)||n<(closed?3:2)||n>256||!Array.isArray(corners)||corners.some(c=>c!=='smooth'&&(!Number.isFinite(c)||c<0)))throw Error('Use 2-256 ordered points (3+ closed) and smooth or nonnegative radii');
 const p=points.map(q=>copyPoint(q.p)),modes=p.map((_,i)=>!closed&&(i===0||i===n-1)?0:corners[i]??0);
 const next=(i:number)=>(i+1)%n,prev=(i:number)=>(i+n-1)%n;
 for(let i=0;i<(closed?n:n-1);i++)if(length(sub(p[next(i)],p[i]))<=curveTolerance)throw Error('Coincident consecutive curve points');
 const nodes=p.map((b,i)=>{
  const mode=modes[i],a=p[prev(i)],c=p[next(i)];
  if(mode===0)return {from:b,to:b,segment:undefined,requested:mode,effective:0,limit:0};
  const incoming=unit(sub(a,b)),outgoing=unit(sub(c,b)),angle=Math.acos(Math.max(-1,Math.min(1,dot(incoming,outgoing))));
  if(Math.PI-angle<1e-7)return {from:b,to:b,segment:undefined,requested:mode,effective:0,limit:0};
  if(angle<1e-7)throw Error('Cannot round a reversing corner '+(i+1));
  const ta=Math.tan(angle/2),la=length(sub(a,b)),lb=length(sub(c,b));
  const budget=Math.min(la*(modes[prev(i)]===0?1:.5),lb*(modes[next(i)]===0?1:.5)),max=budget*ta;
  const effective=mode==='smooth'?0:Math.min(mode,max);
  const from=add(b,mul(incoming,mode==='smooth'?la/2:effective/ta)),to=add(b,mul(outgoing,mode==='smooth'?lb/2:effective/ta));
  let segment:CurveDefinition;
  if(mode==='smooth')segment={type:'bezier',controls:[from,b,to]};
  else{
   const origin=add(b,mul(unit(add(incoming,outgoing)),effective/Math.sin(angle/2)));
   const x=unit(sub(from,origin)),y=mul(incoming,-1);
   segment={type:'arc',origin,x,y,radius:effective,start:0,sweep:Math.PI-angle};
  }
  return {from,to,segment,requested:mode,effective,limit:max}
 });
 const segments:CurveDefinition[]=[];
 const straight=(a:V,b:V)=>{if(length(sub(a,b))>curveTolerance)segments.push({type:'line',start:a,end:b})};
 for(let i=0;i<(closed?n:n-1);i++){const a=nodes[i],b=nodes[next(i)];if(a.segment)segments.push(a.segment);straight(a.to,b.from)}
 if(!segments.length)throw Error('Empty mixed curve');
 const lengths=segments.map(s=>curveLength(s)),total=lengths.reduce((a,b)=>a+b,0);let cumulative=0;
 const breaks=[0,...lengths.map(l=>(cumulative+=l)/total)];breaks[breaks.length-1]=1;
 const def:CurveDefinition=modes.every(m=>m===0)?(n===2&&!closed?{type:'line',start:p[0],end:p[1]}:{type:'polyline',vertices:p,closed}):{type:'pieces',segments,breaks,closed};
 const result=definedCurve(def,'mixed corner curve');
 return {...result,properties:{...result.properties,corners:nodes.map(({requested,effective,limit},i)=>({index:i,requested,effectiveRadius:requested==='smooth'?null:effective,maxRadius:limit})),segments:segments.length}}
}
export function chord(c:Curve):Curve{return line(point(...sample(c,0)),point(...sample(c,1)))}
export function mapCurveDefinition(def:CurveDefinition,transform:(p:V)=>V):CurveDefinition{
 if(def.type==='nurbs-curve')return {...def,points:def.points.map(transform)};
 if(def.type==='pieces')return {...def,segments:def.segments.map(c=>mapCurveDefinition(c,transform))};
 if(def.type==='line')return {type:'line',start:transform(def.start),end:transform(def.end)};
 if(def.type==='polyline')return {...def,vertices:def.vertices.map(transform)};
 if(def.type==='bezier')return {...def,controls:def.controls.map(transform)};
 if(def.type==='spline')return {...def,fit:def.fit.map(transform)};
 const origin=transform(def.origin),x=sub(transform(add(def.origin,def.x)),origin),y=sub(transform(add(def.origin,def.y)),origin);
 return {...def,origin,x:unit(x),y:unit(y),radius:def.radius*length(x)}
}
export function reverseCurve(c:Curve):Curve{
 const def=curveDefinition(c);
 if(def.type==='nurbs-curve')return definedCurve(reversedDefinition(def));
 if(def.type==='pieces')return definedCurve(reversedDefinition(def),'reversed mixed curve');
 if(def.type==='line')return definedCurve({type:'line',start:copyPoint(def.end),end:copyPoint(def.start)},'reversed line');
 if(def.type==='polyline'){const vertices=def.closed?[def.vertices[0],...def.vertices.slice(1).reverse()]:[...def.vertices].reverse();return definedCurve({...def,vertices},'reversed polyline')}
 if(def.type==='bezier')return definedCurve({...def,controls:[...def.controls].reverse()},'reversed Bézier');
 if(def.type==='spline')return definedCurve({...def,fit:[...def.fit].reverse()},'reversed spline');
 return definedCurve({...def,start:def.start+def.sweep,sweep:-def.sweep},'reversed arc')
}
function checkedControls(points:Point[],minimum:number){
 if(!Array.isArray(points)||points.length<minimum)throw Error('Not enough curve points');
 const p=points.map(x=>copyPoint(x.p));
 if(p.slice(1).some((q,i)=>length(sub(q,p[i]))<=curveTolerance)||length(sub(p[0],p.at(-1)!))<=curveTolerance)throw Error('Curve control/fit points must not coincide consecutively or at endpoints');
 return p
}
export function rail(a:Point,b:Point,c:Point):Curve{return definedCurve({type:'bezier',controls:checkedControls([a,b,c],3)},'quadratic control points')}
export function cubicBezier(a:Point,b:Point,c:Point,d:Point):Curve{return definedCurve({type:'bezier',controls:checkedControls([a,b,c,d],4)},'cubic control points')}
export function interpolateSpline(fit:Point[]):Curve{return definedCurve({type:'spline',fit:checkedControls(fit,3)},'through-point cubic spline')}
export function arc(basis:Plane,radius:number,startDegrees:number,sweepDegrees:number):Curve{
 if(!Number.isFinite(radius)||radius<=curveTolerance||![startDegrees,sweepDegrees].every(Number.isFinite)||Math.abs(sweepDegrees)<=1e-8||Math.abs(sweepDegrees)>360)throw Error('Use positive radius and nonzero sweep up to 360 degrees');
 return definedCurve({type:'arc',origin:copyPoint(basis.p),x:copyPoint(basis.frame.x),y:copyPoint(basis.frame.y),radius,start:startDegrees*Math.PI/180,sweep:sweepDegrees*Math.PI/180},'analytic arc')
}
export function circle(basis:Plane,radius:number):Curve{return arc(basis,radius,0,360)}

const axes={XY:[[1,0,0],[0,1,0]],XZ:[[1,0,0],[0,0,1]],YZ:[[0,1,0],[0,0,1]]} as const;
export function frame(origin:V,x:V,y:V):Frame{
 const u=unit(x),z=unit(cross(u,y));return {origin,x:u,y:cross(z,u),z};
}
export function framedPlane(f:Frame,width:number,height:number,axis:Plane['axis']='oriented'):Plane{
 positive(width);positive(height);
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>add(f.origin,add(mul(f.x,a*width/2),mul(f.y,b*height/2)))) as Quad;
 return {kind:'plane',p:f.origin,frame:f,axis,width,height,geometry:[{type:'quad',points:corners,opacity:.17}],properties:{axis,width,height}};
}
export function plane(origin:Point,axis:'XY'|'XZ'|'YZ',width:number,height:number):Plane{
 if(!axes[axis])throw Error('Unknown plane orientation');const [x,y]=axes[axis];
 return framedPlane(frame(origin.p,[...x],[...y]),width,height,axis);
}
export function planeFromPoints(origin:Point,x:Point,y:Point,width:number,height:number):Plane{
 return framedPlane(frame(origin.p,sub(x.p,origin.p),sub(y.p,origin.p)),width,height);
}
export function intersection(a:Plane,b:Plane):Curve{
 const n=a.frame.z,m=b.frame.z,d=cross(n,m),den=dot(d,d);
 if(den<1e-12)throw Error('Planes must have different normals');
 const p=mul(add(mul(cross(m,d),dot(n,a.p)),mul(cross(d,n),dot(m,b.p))),1/den);let dir=unit(d);const dominant=dir.find(n=>Math.abs(n)>1e-8)!;if(dominant<0)dir=mul(dir,-1);
 let lo=-Infinity,hi=Infinity;
 for(const q of [a,b])for(const [axis,bound] of [[q.frame.x,q.width/2],[q.frame.y,q.height/2]] as [V,number][]){
  const b0=dot(sub(p,q.p),axis),s=dot(dir,axis);
  if(Math.abs(s)<1e-10){if(Math.abs(b0)>bound+1e-9)throw Error('No segment in bounded planes');continue}
  const t1=(-bound-b0)/s,t2=(bound-b0)/s;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));
 }
 if(!(hi-lo>1e-8))throw Error('No segment in bounded planes');return definedCurve({type:'line',start:add(p,mul(dir,lo)),end:add(p,mul(dir,hi))},'intersection');
}
export function sample(c:Curve,t:number):V{return evaluateCurve(curveDefinition(c),t)}
export function surfaceDefinition(value:SurfaceInput):SurfaceDefinition{
 if(value.kind==='plane')return {type:'plane',frame:value.frame,width:value.width,height:value.height};
 if(value.definition)return value.definition;
 const legacy=value as Loft;
 if(!legacy.lower||!legacy.upper)throw Error('Expected a mathematical surface definition');
 return {type:'loft',sections:[curveDefinition(legacy.lower),curveDefinition(legacy.upper)],stations:[0,1]}
}
function loftInterval(def:Extract<SurfaceDefinition,{type:'loft'}>,v:number){
 const next=def.stations.findIndex(t=>t>v),i=next<0?def.stations.length-2:Math.max(0,next-1);
 const span=def.stations[i+1]-def.stations[i];return {i,span,t:(v-def.stations[i])/span}
}
export function evaluateSurface(def:SurfaceDefinition,u:number,v:number):V{
 u=normalizedParameter(u);v=normalizedParameter(v);
 if(def.type==='nurbs-surface')return nativeSurface.position(def,u,v);
 if(def.type==='boundary')return boundaryPoint(def,u,v);
 if(def.type==='plane')return add(def.frame.origin,add(mul(def.frame.x,(u-.5)*def.width),mul(def.frame.y,(v-.5)*def.height)));
 if(def.type==='extrusion')return add(evaluateCurve(def.profile,u),mul(def.displacement,v));
 if(def.type==='coons'){
  const b=evaluateCurve(def.bottom,u),t=evaluateCurve(def.top,u),l=evaluateCurve(def.left,v),r=evaluateCurve(def.right,v);
  const c0=mix(evaluateCurve(def.bottom,0),evaluateCurve(def.bottom,1),u),c1=mix(evaluateCurve(def.top,0),evaluateCurve(def.top,1),u);
  return sub(add(mix(b,t,v),mix(l,r,u)),mix(c0,c1,v))
 }
 const {i,t}=loftInterval(def,v);return mix(evaluateCurve(def.sections[i],u),evaluateCurve(def.sections[i+1],u),t)
}
export type SurfacePartials={u?:V;v?:V;diagnostics:string[]};
export function surfacePartials(def:SurfaceDefinition,u:number,v:number):SurfacePartials{
 u=normalizedParameter(u);v=normalizedParameter(v);
 if(def.type==='nurbs-surface'){
  const partial=(t:number,at:(t:number)=>V)=>{
   const a=Math.max(0,t-1e-5),b=Math.min(1,t+1e-5);
   return mul(sub(at(b),at(a)),1/(b-a));
  };
  return {u:partial(u,t=>evaluateSurface(def,t,v)),v:partial(v,t=>evaluateSurface(def,u,t)),diagnostics:[]};
 }
 if(def.type==='boundary')return boundaryPartials(def,u,v);
 if(def.type==='plane')return {u:mul(def.frame.x,def.width),v:mul(def.frame.y,def.height),diagnostics:[]};
 if(def.type==='extrusion'){
  const du=curveDerivative(def.profile,u);return {u:du,v:def.displacement,diagnostics:du?[]:['U tangent undefined at profile corner or seam']}
 }
 if(def.type==='coons'){
  const blend=(a:V|undefined,b:V|undefined,t:number)=>t<=1e-9?a:t>=1-1e-9?b:a&&b?mix(a,b,t):undefined;
  const bu=blend(curveDerivative(def.bottom,u),curveDerivative(def.top,u),v),lv=blend(curveDerivative(def.left,v),curveDerivative(def.right,v),u);
  const p00=evaluateCurve(def.bottom,0),p10=evaluateCurve(def.bottom,1),p01=evaluateCurve(def.top,0),p11=evaluateCurve(def.top,1);
  const du=bu?sub(add(bu,sub(evaluateCurve(def.right,v),evaluateCurve(def.left,v))),mix(sub(p10,p00),sub(p11,p01),v)):undefined;
  const dv=lv?sub(add(lv,sub(evaluateCurve(def.top,u),evaluateCurve(def.bottom,u))),mix(sub(p01,p00),sub(p11,p10),u)):undefined;
  const diagnostics:string[]=[];if(!du)diagnostics.push('U tangent undefined at boundary curve corner');if(!dv)diagnostics.push('V tangent undefined at boundary curve corner');
  return {u:du,v:dv,diagnostics}
 }
 const {i,t,span}=loftInterval(def,v),a=def.sections[i],b=def.sections[i+1],duA=curveDerivative(a,u),duB=curveDerivative(b,u);
 const du=t<=1e-9?duA:t>=1-1e-9?duB:duA&&duB?mix(duA,duB,t):undefined;
 const dv=mul(sub(evaluateCurve(b,u),evaluateCurve(a,u)),1/span),diagnostics:string[]=[];
 if(!du)diagnostics.push('U tangent undefined at curve corner or seam');
 if(v===0||v===1)diagnostics.push('V derivative one-sided at boundary');
 else if(def.stations.slice(1,-1).some(s=>Math.abs(s-v)<=1e-9))diagnostics.push('V derivative one-sided at section station (C0)');
 if(u===0||u===1)diagnostics.push('U derivative at boundary');
 return {u:du,v:dv,diagnostics}
}
export type SurfacePreviewQuality={uSegments?:number;vSegments?:number;tolerance?:number};
export function curveBreaks(def:CurveDefinition):number[]{
 if(def.type==='pieces')return def.breaks.slice(1,-1);
 if(def.type==='polyline'){const p=pathVertices(def),total=pathLength(p);let sum=0;return p.slice(1,-1).map((q,i)=>(sum+=length(sub(q,p[i])))/total)}
 if(def.type==='spline')return def.fit.slice(1,-1).map((_,i)=>(i+1)/(def.fit.length-1));
 return []
}
const orderedParameters=(values:number[])=>[...values].sort((a,b)=>a-b).filter((v,i,a)=>i===0||v-a[i-1]>1e-10);
export function tessellateSurface(def:SurfaceDefinition,quality:SurfacePreviewQuality={}):Primitive[]{
 if(def.type==='nurbs-surface')return nativeSurface.preview(def);
 if(def.type==='boundary')return boundaryTessellation(def,quality);
 const nu=quality.uSegments??(def.type==='plane'?1:32),nv=quality.vSegments??(def.type==='coons'?16:1);
 if(!Number.isInteger(nu)||nu<1||nu>128||!Number.isInteger(nv)||nv<1||nv>64)throw Error('Use U segments 1-128 and V subdivisions 1-64 per station interval');
 const uCurves=def.type==='loft'?def.sections:def.type==='coons'?[def.bottom,def.top]:def.type==='extrusion'?[def.profile]:[];
 const us=orderedParameters([...Array.from({length:nu+1},(_,i)=>i/nu),...uCurves.flatMap(curveBreaks)]);
 const stations=def.type==='loft'?def.stations:def.type==='coons'?orderedParameters([0,1,...curveBreaks(def.left),...curveBreaks(def.right)]):[0,1],out:Primitive[]=[];
 for(let k=1;k<stations.length;k++)for(let j=0;j<nv;j++){
  const v0=stations[k-1]+(stations[k]-stations[k-1])*j/nv,v1=stations[k-1]+(stations[k]-stations[k-1])*(j+1)/nv;
  for(let i=1;i<us.length;i++)out.push({type:'quad',points:[evaluateSurface(def,us[i-1],v0),evaluateSurface(def,us[i],v0),evaluateSurface(def,us[i],v1),evaluateSurface(def,us[i-1],v1)],opacity:.25})
 }
 return out
}
export function definedSurface(def:SurfaceDefinition,quality:SurfacePreviewQuality={}):Surface{
 return {kind:'surface',definition:def,geometry:tessellateSurface(def,quality),properties:{method:def.type,...(def.type==='loft'?{stations:[...def.stations],continuity:'piecewise linear in V (C0)'}:{})}}
}
export const onLoft=(s:SurfaceInput,u:number,v:number):V=>evaluateSurface(surfaceDefinition(s),u,v);
export function multiSectionLoft(sections:Curve[],stations:number[]=[]):Loft{
 if(!Array.isArray(sections)||sections.length<2||sections.length>64)throw Error('Loft needs 2-64 ordered curves');
 if(!Array.isArray(stations))throw Error('Stations must be an ordered array');
 const v=stations.length?stations.map(normalizedParameter):sections.map((_,i)=>i/(sections.length-1));
 if(v.length!==sections.length||v[0]!==0||v.at(-1)!==1||v.some((x,i)=>i>0&&x-v[i-1]<=1e-9))throw Error('Stations must match section count, increase from 0 to 1');
 const def:SurfaceDefinition={type:'loft',sections:sections.map(curveDefinition),stations:v};
 return {...definedSurface(def),lower:sections[0],upper:sections.at(-1)!,sections:[...sections]}
}
export function loft(lower:Curve,upper:Curve):Loft{return multiSectionLoft([lower,upper])}
export function mapSurfaceDefinition(def:SurfaceDefinition,mapPoint:(p:V)=>V,mapDirection:(p:V)=>V,scale:number):SurfaceDefinition{
 if(def.type==='nurbs-surface')return {...def,points:def.points.map(row=>row.map(mapPoint))};
 if(def.type==='boundary')return {...def,edges:def.edges.map(c=>mapCurveDefinition(c,mapPoint)),center:mapPoint(def.center),planar:def.planar?{...def.planar,frame:frame(mapPoint(def.planar.frame.origin),mapDirection(def.planar.frame.x),mapDirection(def.planar.frame.y)),min:def.planar.min.map(x=>x*scale) as DomainPoint,size:def.planar.size.map(x=>x*scale) as DomainPoint}:undefined,ribbons:def.ribbons?.map(r=>r?{...r,otherCenter:mapPoint(r.otherCenter)}:null),tolerance:def.tolerance*scale};
 if(def.type==='plane')return {...def,frame:frame(mapPoint(def.frame.origin),mapDirection(def.frame.x),mapDirection(def.frame.y)),width:def.width*scale,height:def.height*scale};
 if(def.type==='loft')return {...def,sections:def.sections.map(c=>mapCurveDefinition(c,mapPoint)),stations:[...def.stations]};
 if(def.type==='coons')return {...def,bottom:mapCurveDefinition(def.bottom,mapPoint),right:mapCurveDefinition(def.right,mapPoint),top:mapCurveDefinition(def.top,mapPoint),left:mapCurveDefinition(def.left,mapPoint)};
 return {...def,profile:mapCurveDefinition(def.profile,mapPoint),displacement:mul(mapDirection(def.displacement),scale)}
}
export const surfaceTolerance=1e-7;
export function coonsPatch(bottom:Curve,right:Curve,top:Curve,left:Curve):Surface{
 const def:SurfaceDefinition={type:'coons',bottom:curveDefinition(bottom),right:curveDefinition(right),top:curveDefinition(top),left:curveDefinition(left)};
 const check=(a:V,b:V,name:string)=>{if(length(sub(a,b))>surfaceTolerance)throw Error('Patch corner mismatch at '+name+'; check boundary directions')};
 check(sample(bottom,0),sample(left,0),'bottom-left');check(sample(bottom,1),sample(right,0),'bottom-right');
 check(sample(top,0),sample(left,1),'top-left');check(sample(top,1),sample(right,1),'top-right');
 if([bottom,right,top,left].some(c=>length(sub(sample(c,0),sample(c,1)))<=surfaceTolerance))throw Error('Patch boundary must have distinct endpoints');
 return definedSurface(def)
}
export function fourCornerPatch(a:Point,b:Point,c:Point,d:Point):Surface{return coonsPatch(line(a,b),line(b,c),line(d,c),line(a,d))}
export function extrusionSurface(profile:Curve,displacement:V):Surface{
 if(length(displacement)<=curveTolerance||!displacement.every(Number.isFinite))throw Error('Extrusion vector must be finite and nonzero');
 const def:SurfaceDefinition={type:'extrusion',profile:curveDefinition(profile),displacement:copyPoint(displacement)};
 if(![.13,.37,.61,.89].some(u=>{const d=surfacePartials(def,u,.5).u;return d&&length(d)>curveTolerance&&length(cross(unit(d),unit(displacement)))>curveTolerance}))throw Error('Extrusion is degenerate; profile and vector are parallel');
 return definedSurface(def)
}
export function isClosedCurve(c:Curve){
 const def=curveDefinition(c);return def.type==='pieces'&&def.closed||def.type==='polyline'&&def.closed||def.type==='arc'&&Math.abs(Math.abs(def.sweep)-2*Math.PI)<=1e-9
}
type P2=[number,number];
const area2=(a:P2,b:P2,c:P2)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function capPolygon(profile:Curve){
 const def=curveDefinition(profile);
 if(!isClosedCurve(profile)||!['polyline','arc'].includes(def.type))throw Error('Closed extrusion needs a closed polyline or full circle');
 const vertices=def.type==='polyline'?[...def.vertices]:Array.from({length:32},(_,i)=>evaluateCurve(def,i/32));
 const origin=vertices[0],x=unit(sub(vertices[1],origin));let n:V|undefined;
 for(const p of vertices.slice(2)){const q=cross(x,sub(p,origin));if(length(q)>surfaceTolerance){n=unit(q);break}}
 if(!n)throw Error('Closed profile has no planar area');
 if(vertices.some(p=>Math.abs(dot(sub(p,origin),n!))>surfaceTolerance))throw Error('Closed profile is non-planar');
 const y=cross(n,x),points=vertices.map(p=>[dot(sub(p,origin),x),dot(sub(p,origin),y)] as P2);
 const eps=surfaceTolerance*Math.max(surfaceTolerance,...vertices.map((p,i)=>length(sub(p,vertices[(i+1)%vertices.length]))));
 if(vertices.some((p,i)=>vertices.slice(i+1).some(q=>length(sub(p,q))<=surfaceTolerance)))throw Error('Closed profile has repeated vertices');
 const on=(a:P2,b:P2,p:P2)=>Math.abs(area2(a,b,p))<=eps&&p[0]>=Math.min(a[0],b[0])-surfaceTolerance&&p[0]<=Math.max(a[0],b[0])+surfaceTolerance&&p[1]>=Math.min(a[1],b[1])-surfaceTolerance&&p[1]<=Math.max(a[1],b[1])+surfaceTolerance;
 const intersects=(a:P2,b:P2,c:P2,d:P2)=>{const ac=area2(a,b,c),ad=area2(a,b,d),ca=area2(c,d,a),cb=area2(c,d,b);return (ac>eps&&ad< -eps||ac< -eps&&ad>eps)&&(ca>eps&&cb< -eps||ca< -eps&&cb>eps)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)};
 const count=points.length;
 for(let i=0;i<count;i++)for(let j=i+1;j<count;j++)if(j!==i+1&&!(i===0&&j===count-1)&&intersects(points[i],points[(i+1)%count],points[j],points[(j+1)%count]))throw Error('Closed profile self-crosses or touches a nonadjacent edge');
 const signed=points.reduce((sum,p,i)=>sum+p[0]*points[(i+1)%count][1]-p[1]*points[(i+1)%count][0],0)/2;
 if(Math.abs(signed)<=eps)throw Error('Closed profile has zero area');
 const profileNormal=signed>0?n:mul(n,-1),remaining=Array.from({length:count},(_,i)=>i);if(signed<0)remaining.reverse();
 // Remove redundant collinear triangulation vertices only; the original side retains all profile vertices.
 for(let changed=true;changed&&remaining.length>3;){changed=false;for(let i=0;i<remaining.length;i++){const a=points[remaining[(i+remaining.length-1)%remaining.length]],b=points[remaining[i]],c=points[remaining[(i+1)%remaining.length]];if(on(a,c,b)){remaining.splice(i,1);changed=true;break}}}
 const triangles:number[][]=[];
 while(remaining.length>3){let found=false;
  for(let i=0;i<remaining.length;i++){const a=remaining[(i+remaining.length-1)%remaining.length],b=remaining[i],c=remaining[(i+1)%remaining.length],pa=points[a],pb=points[b],pc=points[c];if(area2(pa,pb,pc)<=eps)continue;
   if(remaining.some(j=>j!==a&&j!==b&&j!==c&&area2(pa,pb,points[j])>=-eps&&area2(pb,pc,points[j])>=-eps&&area2(pc,pa,points[j])>=-eps))continue;
   triangles.push([a,b,c]);remaining.splice(i,1);found=true;break
  }
  if(!found)throw Error('Closed profile could not be triangulated; check simple planar boundary')
 }
 triangles.push([...remaining]);
 const area=def.type==='arc'?Math.PI*def.radius*def.radius:Math.abs(signed);
 return {vertices,triangles,area,basisNormal:n,profileNormal,method:def.type==='arc'?'analytic circle (32-sided cap preview)':'planar polygon shoelace and ear-clipped triangles'}
}
export function closedExtrusion(profile:Curve,displacement:V){
 const cap=capPolygon(profile),height=dot(cap.profileNormal,displacement);
 if(!displacement.every(Number.isFinite)||Math.abs(height)<=surfaceTolerance)throw Error('Closed extrusion vector must have nonzero component normal to profile');
 const sideReversed=height<0,side=extrusionSurface(sideReversed?reverseCurve(profile):profile,displacement);
 const direction=dot(cap.basisNormal,displacement)>0;
 function makeCap(end:boolean):Value{
  const forward=end?direction:!direction,normal=forward?cap.basisNormal:mul(cap.basisNormal,-1);
  const geometry:Primitive[]=cap.triangles.map(indices=>({type:'triangle',points:(forward?indices:[...indices].reverse()).map(i=>end?add(cap.vertices[i],displacement):copyPoint(cap.vertices[i]))}));
  return {kind:'cap',geometry,properties:{areaM2:cap.area,normal,method:cap.method}}
 }
 return {side,startCap:makeCap(false),endCap:makeCap(true),profileAreaM2:cap.area,volumeM3:cap.area*Math.abs(height),sideReversed,method:cap.method}
}
export function surfaceNormalAt(def:SurfaceDefinition,u:number,v:number):V|undefined{
 const d=surfacePartials(def,u,v);if(!d.u||!d.v||length(d.u)<=curveTolerance||length(d.v)<=curveTolerance)return;
 const n=cross(unit(d.u),unit(d.v));return length(n)>curveTolerance?unit(n):undefined
}
const quadArea=(q:Quad)=>(length(cross(sub(q[1],q[0]),sub(q[2],q[0])))+length(cross(sub(q[2],q[0]),sub(q[3],q[0]))))/2;
// Deliberately independent of display tessellation: 8x8 chord triangles per UV cell.
export function approximateSurfaceArea(def:SurfaceDefinition,u0=0,u1=1,v0=0,v1=1,segments=8):number{
 if(!Number.isInteger(segments)||segments<1||segments>64)throw Error('Use 1-64 area sampling segments');
 [u0,u1,v0,v1].forEach(normalizedParameter);if(u1<=u0||v1<=v0)throw Error('UV bounds must increase');
 if(def.type==='boundary'){
  if(u0!==0||u1!==1||v0!==0||v1!==1)throw Error('Rectangular UV subregions are not defined for boundary patches');
  return boundaryTessellation(def,{uSegments:segments,vSegments:segments}).reduce((sum,p)=>sum+length(cross(sub(p.points[1],p.points[0]),sub(p.points[2],p.points[0])))/2,0)
 }
 const points=Array.from({length:segments+1},(_,j)=>Array.from({length:segments+1},(_,i)=>evaluateSurface(def,u0+(u1-u0)*i/segments,v0+(v1-v0)*j/segments)));
 let area=0;for(let j=1;j<=segments;j++)for(let i=1;i<=segments;i++)area+=quadArea([points[j-1][i-1],points[j-1][i],points[j][i],points[j][i-1]]);
 return area
}
export function surfaceCell(surface:SurfaceInput,id:string,u0:number,u1:number,v0:number,v1:number,opacity=.25):Cell{
 const def=surfaceDefinition(surface),u=(u0+u1)/2,v=(v0+v1)/2;
 const corners:Quad=[evaluateSurface(def,u0,v0),evaluateSurface(def,u1,v0),evaluateSurface(def,u1,v1),evaluateSurface(def,u0,v1)];
 const d=surfacePartials(def,u,v),normal=surfaceNormalAt(def,u,v);
 if(!normal||!d.u||!d.v)throw Error('Cell '+id+': singular UV center normal');
 const crossFace=cross(sub(corners[1],corners[0]),sub(corners[3],corners[0]));
 if(length(crossFace)<=curveTolerance)throw Error('Cell '+id+': degenerate chord face');
 const faceNormal=unit(crossFace),surfacePoint=evaluateSurface(def,u,v),surfaceFrame=frame(surfacePoint,d.u,d.v),width=length(sub(corners[1],corners[0]));
 return {id,kind:'cell',corners,normal,faceNormal,surfacePoint,surfaceFrame,uv:{u0,u1,v0,v1},geometry:[{type:'quad',points:corners,opacity}],properties:{u,v,width,span:width,widthMethod:'bottom chord (m)',normalMethod:'evaluated UV center',faceAreaM2:quadArea(corners),surfaceAreaApproxM2:approximateSurfaceArea(def,u0,u1,v0,v1),areaMethod:'8x8 UV chord triangles (m²), independent of preview'}}
}
export function grid(surface:SurfaceInput,guides:Guide[]):Grid{
 if(guides.length<2||guides.length>100||new Set(guides.map(g=>g.id)).size!==guides.length||guides.some((g,i)=>!g.id||/[\/]/.test(g.id)||!Number.isFinite(g.at)||g.at<0||g.at>1||(i>0&&g.at<=guides[i-1].at)))throw Error('Guides must have unique IDs and increasing positions in [0,1]');
 return {kind:'collection',members:guides.slice(1).map((g,i)=>surfaceCell(surface,guides[i].id+'/'+g.id,guides[i].at,g.at,0,1))};
}
export function extrudeQuad(corners:Quad,normal:V,depth:number,color:number):Primitive[]{
 positive(depth);const top=corners.map(p=>add(p,mul(normal,depth))) as Quad;
 return [{type:'quad',points:corners,color},{type:'quad',points:top,color},...corners.map((p,j):Primitive=>({type:'quad',points:[p,corners[(j+1)%4],top[(j+1)%4],top[j]],color}))];
}
// Only these runtime metadata results use properties without geometry or members.
const metadataKinds=new Set(['camera','view','page','placement','table','field','level','wallType','openingType']);
export function isValue(value:unknown):value is Value{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const v=value as Value;
 return typeof v.kind==='string'&&(Array.isArray(v.geometry)||Array.isArray(v.members)||
  metadataKinds.has(v.kind)&&!!v.properties&&typeof v.properties==='object'&&!Array.isArray(v.properties)||isMemberSelection(v));
}

// Adapt ordinary returned data for the editor/render adapter only. Project code keeps its real arrays and records.
export function dataValue(v:unknown,ancestors:ReadonlySet<object>=new Set()):Value|undefined{
 if(isValue(v))return v;
 if(v===null||['number','string','boolean','undefined'].includes(typeof v))return {kind:v===null?'null':typeof v,properties:{value:v}};
 if(typeof v==='function')return {kind:'function',properties:{name:v.name}};
 if(typeof v!=='object'||!v)return;
 if(ancestors.has(v))throw Error('Cyclic returned data cannot be inspected');
 if(!Array.isArray(v)&&Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null)return;
 const next=new Set(ancestors);next.add(v);
 const members:Member[]=[];
 for(const [key,value] of Object.entries(v)){const adapted=dataValue(value,next);if(adapted)members.push({...adapted,id:key,access:Array.isArray(v)?Number(key):key,geometry:adapted.geometry??[],properties:adapted.properties??{}})}
 return {kind:Array.isArray(v)?'array':'record',members,properties:{count:members.length}};
}
export function collectValues(exports:Record<string,unknown>):Record<string,Value>{
 const reserved=new Set(['display','groups','commands','visibility']);
 return Object.fromEntries(Object.entries(exports).flatMap(([name,v]):[string,Value][]=>{
  if(reserved.has(name))return [];const value=dataValue(v);return value?[[name,value]]:[];
 }));
}

// Representation values are generic and independent of geometry recipes.
export type SheetSize={widthMm:number;heightMm:number};
export const viewSize:SheetSize={widthMm:160,heightMm:100};
export const pageSize:SheetSize={widthMm:297,heightMm:210};
function validateSheetSize(size:SheetSize){if(!size||![size.widthMm,size.heightMm].every(n=>Number.isFinite(n)&&n>=20&&n<=2000))throw Error('Use physical sizes of 20-2000 mm');return {...size}}
export type PageItem={type:'view'|'table'|'text';ref?:string;text?:string;x:number;y:number;w:number;h:number};
export type Camera=Value&{kind:'camera';properties:{preset:'front'|'axon'}};
export function camera(preset:'front'|'axon'):Camera{
 if(!['front','axon'].includes(preset))throw Error('Use front or axon camera.');
 return {kind:'camera',properties:{preset}};
}
export function view(objects:string[],camera:Camera,colors:Record<string,number>,size:SheetSize=viewSize):Value{
 if(!Array.isArray(objects)||objects.some(n=>typeof n!=='string')||camera?.kind!=='camera'||Object.values(colors).some(n=>!Number.isInteger(n)||n<0||n>0xffffff))throw Error('Invalid view settings');
 return {kind:'view',properties:{objects:[...new Set(objects)],camera,colors,size:validateSheetSize(size)}};
}
export function page(title:string,items:PageItem[],size:SheetSize=pageSize):Value{
 if(typeof title!=='string'||!Array.isArray(items)||items.some(i=>!['view','table','text'].includes(i.type)||i.type!=='text'&&typeof i.ref!=='string'||i.type==='text'&&typeof i.text!=='string'||![i.x,i.y,i.w,i.h].every(Number.isFinite)||i.x<0||i.y<0||i.w<=0||i.h<=0||i.x+i.w>1.00001||i.y+i.h>1.00001))throw Error('Page placements must lie within normalized sheet bounds');
 return {kind:'page',properties:{title,items,size:validateSheetSize(size)}};
}


export type EdgeRule={direction?:'auto'|'forward'|'reverse';mode?:'crease'|'smooth'};
type DomainPoint=[number,number];
export type PatchMethod='quadratic'|'coons'|'minimum-bending';
export type BoundaryDefinition={
 readonly type:'boundary';readonly edges:readonly CurveDefinition[];readonly domain:readonly DomainPoint[];
 readonly center:V;readonly planar?:{frame:Frame;min:DomainPoint;size:DomainPoint;outline:DomainPoint[]};
 readonly modes:readonly ('crease'|'smooth')[];readonly ribbons?:readonly (SharedRibbon|null)[];
 readonly tolerance:number;readonly method?:PatchMethod;
};
type SharedRibbon={otherCenter:V};
export type BoundarySurface=Surface&{definition:BoundaryDefinition;sourceCurves:Curve[];edgeRules:EdgeRule[];directions:boolean[]};
const dsub=(a:DomainPoint,b:DomainPoint):DomainPoint=>[a[0]-b[0],a[1]-b[1]];
const dcross=(a:DomainPoint,b:DomainPoint)=>a[0]*b[1]-a[1]*b[0];
const ddot=(a:DomainPoint,b:DomainPoint)=>a[0]*b[0]+a[1]*b[1];
function edgeChart(domain:readonly DomainPoint[],i:number,q:DomainPoint){
 const a=domain[i],e=dsub(domain[(i+1)%domain.length],a),p=dsub(q,a),l=Math.hypot(...e);
 return {t:Math.max(0,Math.min(1,ddot(p,e)/(l*l))),d:dcross(e,p)/l,normal:[-e[1]/l,e[0]/l] as DomainPoint}
}
function insideOutline(poly:readonly DomainPoint[],q:DomainPoint,tol=1e-9){
 let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[j],b=poly[i],e=dsub(b,a),p=dsub(q,a),l=Math.hypot(...e);
  if(Math.abs(dcross(e,p))<=tol*l&&ddot(p,e)>=-tol*l&&ddot(p,e)<=l*l+tol*l)return true;
  if((a[1]>q[1])!==(b[1]>q[1])&&q[0]<(b[0]-a[0])*(q[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside
 }return inside
}
function curveControls(def:CurveDefinition):V[]{
 switch(def.type){
 case 'nurbs-curve':return def.points;
 case 'line':return [def.start,def.end];
 case 'polyline':return [...def.vertices];
 case 'bezier':return [...def.controls];
 case 'spline':return [...def.fit];
 case 'pieces':return def.segments.flatMap(curveControls);
 case 'arc':return [def.origin,add(def.origin,mul(def.x,def.radius)),add(def.origin,mul(def.y,def.radius))];
 }
}
function edgeSampleParameters(def:CurveDefinition,tolerance:number,min=1):number[]{
 const breaks=orderedParameters([0,...curveBreaks(def),1]),out=[0];
 function refine(a:number,b:number,pa:V,pb:V,depth:number){
  const mid=(a+b)/2,pm=evaluateCurve(def,mid);
  if(depth<8&&[.25,.5,.75].some(t=>length(sub(evaluateCurve(def,a+(b-a)*t),mix(pa,pb,t)))>tolerance)){
   refine(a,mid,pa,pm,depth+1);refine(mid,b,pm,pb,depth+1)
  }else out.push(b);
 }
 const stations=orderedParameters([...breaks,...Array.from({length:min+1},(_,i)=>i/min)]);
 for(let i=1;i<stations.length;i++){const a=stations[i-1],b=stations[i];refine(a,b,evaluateCurve(def,a),evaluateCurve(def,b),0)}
 return out
}
function linearBoundary(def:CurveDefinition):boolean{return def.type==='line'||def.type==='polyline'||def.type==='pieces'&&def.segments.every(linearBoundary)}
function outlinePoints(edges:readonly CurveDefinition[],tolerance:number){
 return edges.flatMap(c=>edgeSampleParameters(c,tolerance,linearBoundary(c)?1:8).slice(0,-1).map(t=>evaluateCurve(c,t)))
}
function boundaryPlanar(edges:readonly CurveDefinition[],tol:number){
 const outline=outlinePoints(edges,Math.max(.0005,tol)),origin=outline[0],xEnd=outline.find(p=>length(sub(p,origin))>tol);
 if(!xEnd)throw Error('Degenerate boundary');
 const x=unit(sub(xEnd,origin)),third=outline.find(p=>length(cross(x,sub(p,origin)))>tol);
 if(!third)throw Error('Boundary has no area');
 const f=frame(origin,x,sub(third,origin));
 if(edges.flatMap(curveControls).some(p=>Math.abs(dot(sub(p,origin),f.z))>tol))return undefined;
 const local=outline.map(p=>[dot(sub(p,origin),f.x),dot(sub(p,origin),f.y)] as DomainPoint);
 const margin=edges.every(linearBoundary)?0:Math.max(.0005,tol);
 const min=[Math.min(...local.map(p=>p[0]))-margin,Math.min(...local.map(p=>p[1]))-margin] as DomainPoint;
 const size=[Math.max(...local.map(p=>p[0]))+margin-min[0],Math.max(...local.map(p=>p[1]))+margin-min[1]] as DomainPoint;
 if(size.some(s=>s<=tol))throw Error('Degenerate planar boundary');
 const normalized=local.map(p=>[(p[0]-min[0])/size[0],(p[1]-min[1])/size[1]] as DomainPoint);
 // The projected polygon must be simple and have positive enclosed area; reuse
 // the checked planar triangulator, avoiding an independent topology model.
 capPolygon(polyline(outline.map(p=>point(...p)),'closed'));
 return {frame:f,min,size,outline:normalized}
}
function ribbonDirection(def:BoundaryDefinition,i:number,t:number):V{
 const curve=def.edges[i],p=evaluateCurve(curve,t),distance=edgeChart(def.domain,i,[.5,.5]).d;
 let v=mul(sub(def.center,p),1/distance);
 const shared=def.ribbons?.[i];
 if(shared){
  const derivative=curveDerivative(curve,t)??(t<1e-8?curveDerivative(curve,1e-7):t>1-1e-8?curveDerivative(curve,1-1e-7):undefined);
  if(!derivative||length(derivative)<curveTolerance)throw Error('Smooth edge has undefined tangent');
  const tangent=unit(derivative),own=cross(tangent,v),other=cross(tangent,sub(shared.otherCenter,p));
  if(length(own)<curveTolerance||length(other)<curveTolerance)throw Error('Smooth edge has degenerate cross direction');
  const n=unit(own),m=unit(other),aligned=dot(n,m)<0?mul(m,-1):m;
  const common=unit(add(n,aligned));
  v=sub(v,mul(common,dot(v,common)));
  if(length(cross(tangent,v))<curveTolerance)throw Error('Incompatible shared-edge tangent planes');
 }
 return v
}
const finePlanarOutlines=new WeakMap<BoundaryDefinition,DomainPoint[]>();
function boundedContains(def:BoundaryDefinition,q:DomainPoint){
 const {frame:f,min,size,outline}=def.planar!,eps=def.tolerance/Math.min(...size);
 if(def.edges.every(linearBoundary))return insideOutline(outline,q,eps);
 const band=Math.max(.0005,def.tolerance)/Math.min(...size)*2;
 const near=outline.some((a,i)=>{const b=outline[(i+1)%outline.length],e=dsub(b,a),p=dsub(q,a),t=Math.max(0,Math.min(1,ddot(p,e)/ddot(e,e)));return Math.hypot(p[0]-e[0]*t,p[1]-e[1]*t)<=band});
 if(!near)return insideOutline(outline,q,eps);
 let fine=finePlanarOutlines.get(def);
 if(!fine){fine=outlinePoints(def.edges,Math.max(1e-9,def.tolerance/4)).map(p=>[(dot(sub(p,f.origin),f.x)-min[0])/size[0],(dot(sub(p,f.origin),f.y)-min[1])/size[1]] as DomainPoint);finePlanarOutlines.set(def,fine)}
 return insideOutline(fine,q,eps)
}
// Derived six-coefficient vector-valued quadratic fit in the normalized
// polygon chart. It is solved once per definition, not once per query.
// Center-relative samples preserve precision under large world translations.
const boundaryFits=new WeakMap<BoundaryDefinition,V[]>();
const quadraticBasis=(q:DomainPoint)=>{const x=2*q[0]-1,y=2*q[1]-1;return [1,x,y,x*x,x*y,y*y]};
function boundaryQuadratic(def:BoundaryDefinition):V[]{
 const previous=boundaryFits.get(def);if(previous)return previous;
 const m=Array.from({length:6},()=>Array(9).fill(0) as number[]);
 for(let i=0;i<def.edges.length;i++){
  const a=def.domain[i],b=def.domain[(i+1)%def.domain.length];
  for(let j=0;j<=16;j++){
   const t=j/16,q:DomainPoint=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
   const basis=quadraticBasis(q),p=sub(evaluateCurve(def.edges[i],t),def.center),w=j===0||j===16?.5:1;
   for(let r=0;r<6;r++){
    for(let c=0;c<6;c++)m[r][c]+=w*basis[r]*basis[c];
    for(let c=0;c<3;c++)m[r][6+c]+=w*basis[r]*p[c]
   }
  }
 }
 for(let c=0;c<6;c++){
  let pivot=c;for(let r=c+1;r<6;r++)if(Math.abs(m[r][c])>Math.abs(m[pivot][c]))pivot=r;
  if(Math.abs(m[pivot][c])<1e-10)throw Error('Degenerate quadratic boundary fit');
  [m[c],m[pivot]]=[m[pivot],m[c]];const d=m[c][c];for(let k=c;k<9;k++)m[c][k]/=d;
  for(let r=0;r<6;r++)if(r!==c){const f=m[r][c];for(let k=c;k<9;k++)m[r][k]-=f*m[c][k]}
 }
 const result=m.map(row=>row.slice(6) as V);boundaryFits.set(def,result);return result
}
function fitPoint(def:BoundaryDefinition,fit:V[],q:DomainPoint):V{
 const x=2*q[0]-1,y=2*q[1]-1,xx=x*x,xy=x*y,yy=y*y;
 const [a,b,c,d,e,f]=fit;
 return [0,1,2].map(i=>def.center[i]+a[i]+b[i]*x+c[i]*y+d[i]*xx+e[i]*xy+f[i]*yy) as V
}
// Blend residuals (exact curve minus fitted curve), rather than blending
// absolute positions towards an arbitrary center. Adjacent side distances
// provide a smooth interior edge parameter; it becomes exact on the edge.
function correctedFit(def:BoundaryDefinition,q:DomainPoint,charts:ReturnType<typeof edgeChart>[],fit:(q:DomainPoint)=>V):V{
 const count=charts.length;
 let sum:V=[0,0,0],weight=0;
 for(let i=0;i<count;i++){
  const prev=charts[(i+count-1)%count].d,next=charts[(i+1)%count].d;
  const t=Math.max(0,Math.min(1,prev/(prev+next||1))),a=def.domain[i],b=def.domain[(i+1)%count];
  const on:DomainPoint=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const w=1/(charts[i].d*charts[i].d),residual=sub(evaluateCurve(def.edges[i],t),fit(on));
  sum=add(sum,mul(residual,w));weight+=w
 }
 return add(fit(q),mul(sum,1/weight))
}
// Salvi (2020), "A multi-sided generalization of the C0 Coons patch":
// https://3dgeo.iit.bme.hu/papers/multisided/c0coons.pdf
// Wachspress vertex coordinates on a regular convex polygon. A local
// Coons ribbon spans each side and its two adjacent sides; far side
// is a Hermite connector (the actual opposite curve for four sides).
const coonsOpposites=new WeakMap<BoundaryDefinition,CurveDefinition[]>();
function oppositeCurves(def:BoundaryDefinition):CurveDefinition[]{
 const previous=coonsOpposites.get(def);if(previous)return previous;
 const n=def.edges.length,edge=(i:number)=>def.edges[(i+n)%n],tangent=(c:CurveDefinition,t:number)=>curveDerivative(c,t)??mul(sub(evaluateCurve(c,t===0?1e-6:1),evaluateCurve(c,t===0?0:1-1e-6)),1e6);
 const result=def.edges.map((_,i):CurveDefinition=>{
  if(n===4)return edge(i+2);
  const p=evaluateCurve(edge(i+1),1),q=evaluateCurve(edge(i-1),0);
  if(n===3)return {type:'line',start:p,end:q};
  return {type:'bezier',controls:[p,add(p,mul(tangent(edge(i+2),0),1/3)),sub(q,mul(tangent(edge(i-2),1),1/3)),q]}
 });
 coonsOpposites.set(def,result);return result
}
function generalizedCoons(def:BoundaryDefinition,charts:ReturnType<typeof edgeChart>[]):V{
 const n=charts.length,edge=(i:number)=>def.edges[(i+n)%n];
 // For a square chart all four ribbons give the same ordinary Coons
 // patch. Evaluate it once, rather than four equivalent blends.
 if(n===4){
  const t=charts[0].t,d=charts[0].d/(charts[0].d+charts[2].d);
  const bottom=evaluateCurve(edge(0),t),top=evaluateCurve(edge(2),1-t),left=evaluateCurve(edge(3),1-d),right=evaluateCurve(edge(1),d);
  const corners=mix(mix(evaluateCurve(edge(0),0),evaluateCurve(edge(0),1),t),mix(evaluateCurve(edge(3),0),evaluateCurve(edge(1),1),t),d);
  return sub(add(mix(bottom,top,d),mix(left,right,t)),corners)
 }
 const opposites=oppositeCurves(def);
 const w=charts.map((c,i)=>1/(Math.max(c.d,1e-12)*Math.max(charts[(i+n-1)%n].d,1e-12))),total=w.reduce((a,b)=>a+b,0),lambda=w.map(x=>x/total);
 let sum:V=[0,0,0];
 for(let i=0;i<n;i++){
  const extent=lambda[i]+lambda[(i+1)%n];if(extent<1e-14)continue;
  const t=lambda[(i+1)%n]/extent,d=1-extent;
  const bottom=evaluateCurve(edge(i),t),top=evaluateCurve(opposites[i],1-t),left=evaluateCurve(edge(i-1),1-d),right=evaluateCurve(edge(i+1),d);
  const corners=mix(mix(evaluateCurve(edge(i),0),evaluateCurve(edge(i),1),t),mix(evaluateCurve(edge(i-1),0),evaluateCurve(edge(i+1),1),t),d);
  const ribbon=sub(add(mix(bottom,top,d),mix(left,right,t)),corners);
  sum=add(sum,mul(ribbon,extent/2))
 }
 return sum
}
// Thin-plate spline interpolation minimizes integrated squared second
// derivatives on the plane for sampled constraints (not the nonlinear
// geometric bending energy of a 3D surface). Affine term is unpenalized.
// Correct only the between-sample boundary residual to retain exact curves.
type ThinPlateFit={sites:DomainPoint[];coefficients:V[]};
const bendingFits=new WeakMap<BoundaryDefinition,ThinPlateFit>();
function thinPlateKernel(a:DomainPoint,b:DomainPoint){
 const x=a[0]-b[0],y=a[1]-b[1],r=x*x+y*y;return r<1e-24?0:.5*r*Math.log(r)
}
function thinPlateFit(def:BoundaryDefinition):ThinPlateFit{
 const previous=bendingFits.get(def);if(previous)return previous;
 const sites:DomainPoint[]=[],values:V[]=[],steps=Math.max(4,Math.min(12,Math.floor(128/def.edges.length)));
 for(let i=0;i<def.edges.length;i++){
  const a=def.domain[i],b=def.domain[(i+1)%def.domain.length];
  for(let j=0;j<steps;j++){
   const t=j/steps;sites.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);values.push(sub(evaluateCurve(def.edges[i],t),def.center))
  }
 }
 const n=sites.length,size=n+3,m=Array.from({length:size},()=>new Float64Array(size+3));
 for(let i=0;i<n;i++){
  for(let j=0;j<n;j++)m[i][j]=thinPlateKernel(sites[i],sites[j]);
  m[i][n]=m[n][i]=1;m[i][n+1]=m[n+1][i]=sites[i][0];m[i][n+2]=m[n+2][i]=sites[i][1];
  for(let k=0;k<3;k++)m[i][size+k]=values[i][k]
 }
 for(let c=0;c<size;c++){
  let pivot=c;for(let r=c+1;r<size;r++)if(Math.abs(m[r][c])>Math.abs(m[pivot][c]))pivot=r;
  if(Math.abs(m[pivot][c])<1e-12)throw Error('Degenerate minimum-bending fit');
  [m[c],m[pivot]]=[m[pivot],m[c]];const d=m[c][c];for(let k=c;k<size+3;k++)m[c][k]/=d;
  for(let r=0;r<size;r++)if(r!==c){const f=m[r][c];if(Math.abs(f)>1e-16)for(let k=c;k<size+3;k++)m[r][k]-=f*m[c][k]}
 }
 const fit={sites,coefficients:m.map(r=>Array.from(r.slice(size)) as V)};bendingFits.set(def,fit);return fit
}
function thinPlatePoint(def:BoundaryDefinition,fit:ThinPlateFit,q:DomainPoint):V{
 const {sites,coefficients:c}=fit,n=sites.length,out:V=[0,0,0];
 for(let j=0;j<3;j++)out[j]=def.center[j]+c[n][j]+c[n+1][j]*q[0]+c[n+2][j]*q[1];
 for(let i=0;i<n;i++){const w=thinPlateKernel(sites[i],q);for(let j=0;j<3;j++)out[j]+=w*c[i][j]}
 return out
}
export function boundaryPoint(def:BoundaryDefinition,u:number,v:number,check=true):V{
 const q:DomainPoint=[u,v];
 if(def.planar){
  const {frame:f,min,size,outline}=def.planar;
  if(check&&!boundedContains(def,q))throw Error('Point outside bounded plane');
  return add(f.origin,add(mul(f.x,min[0]+u*size[0]),mul(f.y,min[1]+v*size[1])))
 }
 const charts=def.domain.map((_,i)=>edgeChart(def.domain,i,q));
 if(check&&charts.some(c=>c.d< -1e-8))throw Error('Point outside polygon parameter domain');
 const edge=charts.findIndex(c=>Math.abs(c.d)<1e-10);
 if(edge>=0)return evaluateCurve(def.edges[edge],charts[edge].t);
 if(!def.ribbons?.some(Boolean)){
  if(def.method==='coons')return generalizedCoons(def,charts);
  if(def.method==='minimum-bending'){const fit=thinPlateFit(def);return correctedFit(def,q,charts,p=>thinPlatePoint(def,fit,p))}
  const fit=boundaryQuadratic(def);return correctedFit(def,q,charts,p=>fitPoint(def,fit,p))
 }
 // Explicit legacy shared-tangent patches retain their ribbon law.
 // Inverse-square side-distance blending: each ribbon interpolates its
 // boundary; other weights and first derivatives vanish along that edge.
 let weight=0,sum:V=[0,0,0];for(let i=0;i<charts.length;i++){
  const {t,d}=charts[i],w=1/(d*d);
  const ribbon=add(evaluateCurve(def.edges[i],t),mul(ribbonDirection(def,i,t),d));
  sum=add(sum,mul(ribbon,w));weight+=w
 }return mul(sum,1/weight)
}
export function boundaryPartials(def:BoundaryDefinition,u:number,v:number):SurfacePartials{
 if(def.planar)return {u:mul(def.planar.frame.x,def.planar.size[0]),v:mul(def.planar.frame.y,def.planar.size[1]),diagnostics:[]};
 const q:DomainPoint=[u,v],edges=def.domain.map((_,i)=>edgeChart(def.domain,i,q));
 if(edges.filter(e=>Math.abs(e.d)<1e-8).length>1)return {diagnostics:['Corner derivative is undefined']};
 const h=1e-5;
 const sample=(a:number,b:number)=>{try{return boundaryPoint(def,a,b)}catch{return undefined}};
 const center=sample(u,v);
 if(!center)return {diagnostics:['Outside polygon parameter domain']};
 const partial=(a:number,b:number)=>{const lo=sample(u-a*h,v-b*h),hi=sample(u+a*h,v+b*h);return lo&&hi?mul(sub(hi,lo),.5/h):hi?mul(sub(hi,center),1/h):lo?mul(sub(center,lo),1/h):undefined};
 const du=partial(1,0),dv=partial(0,1);
 return {u:du,v:dv,diagnostics:du&&dv?[]:['One or more polygon-chart derivatives undefined']};
}
export function boundaryEdgeNormal(def:BoundaryDefinition,i:number,t:number):V|undefined{
 const c=def.edges[i],du=curveDerivative(c,t);if(!du||length(du)<curveTolerance)return;
 if(def.planar)return def.planar.frame.z;
 const a=def.domain[i],b=def.domain[(i+1)%def.domain.length],q:DomainPoint=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 const chart=edgeChart(def.domain,i,q),h=1e-6;
 const inward=def.ribbons?.some(Boolean)?ribbonDirection(def,i,t):mul(sub(boundaryPoint(def,q[0]+h*chart.normal[0],q[1]+h*chart.normal[1],false),boundaryPoint(def,...q)),1/h);
 const n=cross(du,inward);return length(n)>curveTolerance?unit(n):undefined
}
// Derived preview only. The browser worker may share this bounded cache between
// executions of identical core source; the standalone project needs no cache host.
let boundaryMeshCache=new Map<string,Primitive[]>(),boundaryInteractivePreview=false;
export function setBoundaryPreviewMode(active:boolean){boundaryInteractivePreview=active}
export function setBoundaryMeshCache(cache:Map<string,Primitive[]>){boundaryMeshCache=cache}
export const boundaryCacheMetrics={hits:0,misses:0};
function boundaryTessellation(def:BoundaryDefinition,quality:SurfacePreviewQuality={}):Primitive[]{
 if(boundaryInteractivePreview&&Object.keys(quality).length===0)quality={uSegments:4,vSegments:4,tolerance:.012};
 const key=JSON.stringify([def,quality]),previous=boundaryMeshCache.get(key);
 if(previous){boundaryCacheMetrics.hits++;boundaryMeshCache.delete(key);boundaryMeshCache.set(key,previous);return previous}
 boundaryCacheMetrics.misses++;const result=buildBoundaryTessellation(def,quality);
 if(result.length<20000){boundaryMeshCache.set(key,result);while(boundaryMeshCache.size>32)boundaryMeshCache.delete(boundaryMeshCache.keys().next().value!)}
 return result
}
function buildBoundaryTessellation(def:BoundaryDefinition,quality:SurfacePreviewQuality={}):Primitive[]{
 const tol=quality.tolerance??.002,edges=def.edges,tri=(a:V,b:V,c:V):Primitive=>({type:'triangle',points:[a,b,c],color:0xb0b5be,opacity:1,shaded:true,showEdges:false});
 if(def.planar){
  const outline=outlinePoints(edges,tol);
  const data=capPolygon(polyline(outline.map(p=>point(...p)),'closed'));
  return data.triangles.map(t=>tri(...t.map(i=>data.vertices[i]) as [V,V,V]));
 }
 const perEdge=edges.map(e=>edgeSampleParameters(e,tol,Math.max(4,Math.min(32,quality.uSegments??8))));
 const chart:DomainPoint[]=perEdge.flatMap((ts,i)=>ts.slice(0,-1).map(t=>{
  const a=def.domain[i],b=def.domain[(i+1)%edges.length];return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t] as DomainPoint
 }));
 let layers=Math.max(2,Math.min(32,quality.vSegments??6));
 // Increase radial resolution when midpoint chord error is excessive.
 if(quality.vSegments===undefined)while(layers<24&&chart.some(q=>{
  const a=.5,b=.5,step=1/layers;
  for(let j=0;j<layers;j++){const r0=j*step,r1=(j+1)*step;
   const p0=boundaryPoint(def,a+(q[0]-a)*r0,b+(q[1]-b)*r0),p1=boundaryPoint(def,a+(q[0]-a)*r1,b+(q[1]-b)*r1),m=boundaryPoint(def,a+(q[0]-a)*(r0+r1)/2,b+(q[1]-b)*(r0+r1)/2);
   if(length(sub(m,mix(p0,p1,.5)))>tol)return true
  }return false
 }))layers*=2;
 const center=boundaryPoint(def,.5,.5),rings=Array.from({length:layers},(_,i)=>chart.map(q=>boundaryPoint(def,.5+(q[0]-.5)*(i+1)/layers,.5+(q[1]-.5)*(i+1)/layers)));
 const n=chart.length,out:Primitive[]=[];
 for(let j=0;j<n;j++){const k=(j+1)%n;out.push(tri(center,rings[0][j],rings[0][k]));for(let i=1;i<layers;i++){out.push(tri(rings[i-1][j],rings[i][j],rings[i][k]),tri(rings[i-1][j],rings[i][k],rings[i-1][k]))}}
 return out
}
function boundaryResult(def:BoundaryDefinition,sourceCurves:Curve[],edgeRules:EdgeRule[],directions:boolean[]):BoundarySurface{
 const faces=boundaryTessellation(def);
 // A convex chart is not a validity proof for concave/folded spatial loops.
 const vertices=def.edges.map(c=>evaluateCurve(c,0));
 const normal=vertices.reduce((n,p,i)=>add(n,cross(sub(p,def.center),sub(vertices[(i+1)%vertices.length],def.center))),[0,0,0] as V);
 const projectedFold= !def.planar&&faces.some(t=>dot(cross(sub(t.points[1],t.points[0]),sub(t.points[2],t.points[0])),normal)<-1e-12);
 return {kind:'surface',definition:def,sourceCurves,edgeRules,directions,geometry:faces,members:def.edges.map((edge,i)=>{const c=definedCurve(edge,'boundary edge');return {...c,id:'edge'+(i+1),geometry:c.geometry??[],properties:{...c.properties,boundaryEdgeIndex:i,continuity:def.modes[i],direction:directions[i]?'reverse':'forward'}}}),properties:{method:def.planar?(def.edges.every(linearBoundary)?'planar polygon':'bounded plane'):def.ribbons?.some(Boolean)?'shared-tangent ribbon':def.method==='coons'?'generalized Coons (C0)':def.method==='minimum-bending'?'thin-plate minimum bending (sampled + boundary correction)':'quadratic fit + exact boundary correction',edgeCount:def.edges.length,parameterDomain:def.planar?'normalized bounded planar chart':'convex n-gon chart in [0,1]²',domain:def.planar?def.planar.outline:def.domain,edgeModes:def.modes,resolvedDirections:directions.map(x=>x?'reverse':'forward'),previewTriangles:faces.length,...(projectedFold?{shapeWarning:'Preview folds in average-plane projection; spatial patch validity is not guaranteed'}:{}),tolerance:def.tolerance,continuity:def.modes.includes('smooth')?'Smooth edges await explicit patch group':'G0 boundaries'}}
}
export function boundaryPatch(curves:Curve[],rules:EdgeRule[]=[],tolerance=1e-6,method:PatchMethod='quadratic'):BoundarySurface{
 if(!['quadratic','coons','minimum-bending'].includes(method))throw Error('Choose a supported patch method');
 if(!Array.isArray(curves)||curves.length<3||curves.length>32||!Number.isFinite(tolerance)||tolerance<=0)throw Error('Patch needs 3–32 ordered boundaries and positive tolerance');
 const raw=curves.map(curveDefinition),options=raw.map((_,i)=>rules[i]??{});
 const directionsFor=(first:boolean)=>{
  const result=[first];for(let i=1;i<raw.length;i++){
   const last=evaluateCurve(raw[i-1],result[i-1]?0:1),f=length(sub(last,evaluateCurve(raw[i],0)))<=tolerance,r=length(sub(last,evaluateCurve(raw[i],1)))<=tolerance;
   const direction=options[i].direction??'auto';if(direction==='forward'?!f:direction==='reverse'?!r:!f&&!r)return;
   result.push(direction==='reverse'||direction==='auto'&&!f)
  }
  if(length(sub(evaluateCurve(raw.at(-1)!,result.at(-1)?0:1),evaluateCurve(raw[0],first?1:0)))>tolerance)return;
  return result
 };
 if(options.some(r=>r.mode&&!['crease','smooth'].includes(r.mode)||r.direction&&!['auto','forward','reverse'].includes(r.direction)))throw Error('Invalid patch edge rule');
 if(raw.some(c=>length(sub(evaluateCurve(c,0),evaluateCurve(c,1)))<=tolerance))throw Error('Boundary edges need distinct ends; split closed curves');
 const first=options[0].direction??'auto',directions=first==='forward'?directionsFor(false):first==='reverse'?directionsFor(true):directionsFor(false)??directionsFor(true);
 if(!directions)throw Error('Patch boundaries must form a closed ordered loop; check direction and endpoint gaps');
 const edges=raw.map((c,i)=>directions[i]?reversedDefinition(c):c),vertices=edges.map(c=>evaluateCurve(c,0));
 if(vertices.some((p,i)=>vertices.slice(i+1).some(q=>length(sub(p,q))<=tolerance)))throw Error('Repeated patch vertex');
 const center=mul(vertices.reduce(add,[0,0,0] as V),1/vertices.length);
 const domain=vertices.map((_,i)=>[.5+.48*Math.cos(2*Math.PI*i/vertices.length),.5+.48*Math.sin(2*Math.PI*i/vertices.length)] as DomainPoint);
 const planar=boundaryPlanar(edges,tolerance);
 if(!planar){
  // Restrict the experimental spatial chart to a loop with a simple
  // projection on its average polygon plane; reject folded input.
  const n=vertices.reduce((a,p,i)=>add(a,cross(sub(p,center),sub(vertices[(i+1)%vertices.length],center))),[0,0,0] as V);
  if(length(n)<=tolerance*tolerance)throw Error('Spatial boundary has degenerate projected area');
  const normal=unit(n),projected=outlinePoints(edges,.002).map(p=>sub(p,mul(normal,dot(sub(p,center),normal))));
  try{capPolygon(polyline(projected.map(p=>point(...p)),'closed'))}catch(e){throw Error('Spatial boundary projection must be simple: '+String(e))}
 }
 const def:BoundaryDefinition={type:'boundary',edges,domain,center,planar,modes:options.map(e=>e.mode??'crease'),tolerance,method};
 return boundaryResult(def,[...curves],options,directions)
}



type NetworkInput=Curve|NetworkInput[]|{kind:'collection';members:NetworkInput[]};
type NetEdge={a:number;b:number;curve:Curve;sources:Set<number>};
/** Exact restricted span expressed using the existing mathematical primitives. */
function sliceCurve(def:CurveDefinition,a:number,b:number):CurveDefinition{
 if(a<=1e-12&&b>=1-1e-12)return def;
 if(def.type==='line')return {type:'line',start:evaluateCurve(def,a),end:evaluateCurve(def,b)};
 if(def.type==='arc')return {...def,start:def.start+a*def.sweep,sweep:(b-a)*def.sweep};
 if(def.type==='bezier'){
  const split=(p:readonly V[],t:number)=>{let row=p.map(copyPoint),left=[row[0]],right=[row.at(-1)!];while(row.length>1){row=row.slice(1).map((q,i)=>mix(row[i],q,t));left.push(row[0]);right.unshift(row.at(-1)!)}return [left,right]};
  return {type:'bezier',controls:split(split(def.controls,b)[0],a/b)[1]};
 }
 if(def.type==='polyline'){
  const ts=[a,...curveBreaks(def).filter(t=>t>a+1e-12&&t<b-1e-12),b],vertices=ts.map(t=>evaluateCurve(def,t));
  return vertices.length===2?{type:'line',start:vertices[0],end:vertices[1]}:{type:'polyline',vertices,closed:false}
 }
 if(def.type==='spline'){
  const n=def.fit.length-1,segments=Array.from({length:n},(_,i):CurveDefinition=>{
   const {p,q,m,k}=splineSegment(def.fit,(i+.5)/n);return {type:'bezier',controls:[p,add(p,mul(m,1/3)),sub(q,mul(k,1/3)),q]}
  });return sliceCurve({type:'pieces',segments,breaks:Array.from({length:n+1},(_,i)=>i/n),closed:false},a,b)
 }
 if(def.type==='nurbs-curve')throw Error('Partial native boundary curves are not qualified');
 const segments:CurveDefinition[]=[],breaks=[0];
 for(let i=0;i<def.segments.length;i++){
  const lo=def.breaks[i],hi=def.breaks[i+1],start=Math.max(a,lo),end=Math.min(b,hi);
  if(end-start<=1e-12)continue;
  segments.push(sliceCurve(def.segments[i],(start-lo)/(hi-lo),(end-lo)/(hi-lo)));breaks.push((end-a)/(b-a))
 }
 if(segments.length===1)return segments[0];
 breaks[breaks.length-1]=1;return {type:'pieces',segments,breaks,closed:false}
}
// Candidate search uses adaptive evaluated chords, never the rendered mesh.
// Regular intersections refine against both mathematical curves in 3D.
function refineCurveCrossing(a:CurveDefinition,b:CurveDefinition,x:number,y:number,tol:number):[number,number]|undefined{
 for(let i=0;i<24;i++){
  const r=sub(evaluateCurve(a,x),evaluateCurve(b,y)),error=length(r);
  if(error<=tol*.25)return [x,y];
  const u=curveDerivative(a,x),v=curveDerivative(b,y);if(!u||!v)break;
  const n=cross(u,v),den=dot(n,n);if(den<=dot(u,u)*dot(v,v)*1e-14)break;
  const dx=-dot(cross(r,v),n)/den,dy=-dot(cross(r,u),n)/den;
  let moved=false;for(const factor of [1,.5,.25,.125]){
   const s=Math.min(1,Math.max(0,x+dx*factor)),t=Math.min(1,Math.max(0,y+dy*factor));
   if(length(sub(evaluateCurve(a,s),evaluateCurve(b,t)))<error){x=s;y=t;moved=true;break}
  }if(!moved)break;
 }
 if(length(sub(evaluateCurve(a,x),evaluateCurve(b,y)))<=tol*.5)return [x,y];
}

// Face discovery splits evaluated, intersecting spans and retains the closed regions.
export function discoverPatches(input:NetworkInput[],tolerance=1e-6,method:PatchMethod='quadratic'):BoundarySurface[]{
 if(!Number.isFinite(tolerance)||tolerance<=0||tolerance>.1)throw Error('Choose a positive patch tolerance up to 0.1 m');
 const curves:Curve[]=[];const flatten=(v:NetworkInput)=>{if(Array.isArray(v))v.forEach(flatten);else if(v?.kind==='collection')v.members.forEach(flatten);else if(v?.kind==='curve')curves.push(v);else throw Error('Patch requires curves or lists of curves')};flatten(input);
 if(!curves.length||curves.length>256)throw Error('Patch requires 1–256 curves');

 const spans:{def:CurveDefinition;cuts:number[];source:number}[]=[];
 const push=(def:CurveDefinition,source:number)=>spans.push({def,cuts:[0,1],source});
 for(const [source,c] of curves.entries()){
  const d=curveDefinition(c);
  if(d.type==='polyline'){for(let i=0;i<d.vertices.length-(d.closed?0:1);i++)push({type:'line',start:d.vertices[i],end:d.vertices[(i+1)%d.vertices.length]},source)}
  else if(d.type==='pieces'&&d.closed)d.segments.forEach(e=>push(e,source));
  else if(d.type==='arc'&&isClosedCurve(c)){for(let i=0;i<4;i++)push({...d,start:d.start+d.sweep*i/4,sweep:d.sweep/4},source)}
  else push(d,source);
 }
 if(spans.length>512)throw Error('Patch network exceeds 512 spans; select a smaller region');
 const seedTolerance=Math.max(.0005,tolerance*2),pad=seedTolerance*3;
 const samples=spans.map(s=>(s.def.type==='line'?[0,1]:edgeSampleParameters(s.def,seedTolerance,8)).map(t=>({t,p:evaluateCurve(s.def,t)})));
 const bounds=(ps:V[])=>[ps.reduce((lo,p)=>lo.map((v,i)=>Math.min(v,p[i])) as V,[Infinity,Infinity,Infinity] as V),ps.reduce((hi,p)=>hi.map((v,i)=>Math.max(v,p[i])) as V,[-Infinity,-Infinity,-Infinity] as V)];
 const overlaps=(a:V[],b:V[])=>a[0].every((x,i)=>x<=b[1][i]+pad&&b[0][i]<=a[1][i]+pad);
 const boxes=samples.map(s=>bounds(s.map(x=>x.p)));
 const pieces=samples.map(s=>s.slice(1).map((q,i)=>({a:s[i],b:q,box:bounds([s[i].p,q.p])})));
 const cutLine=(s:typeof spans[number],p:V)=>{if(s.def.type!=='line')return;const a=s.def.start,u=sub(s.def.end,a),t=dot(sub(p,a),u)/dot(u,u);if(t>0&&t<1&&length(sub(p,add(a,mul(u,t))))<=tolerance)s.cuts.push(t)};
 let comparisons=0;
 for(let i=0;i<spans.length;i++)for(let j=i+1;j<spans.length;j++){
  if(!overlaps(boxes[i],boxes[j]))continue;
  const a=spans[i],b=spans[j];
  for(const t of [0,1]){cutLine(a,evaluateCurve(b.def,t));cutLine(b,evaluateCurve(a.def,t))}
  const accept=(x:number,y:number)=>{const hit=refineCurveCrossing(a.def,b.def,x,y,tolerance);if(hit){a.cuts.push(hit[0]);b.cuts.push(hit[1])}};
  for(const A of pieces[i])for(const B of pieces[j]){
   if(++comparisons>4000000)throw Error('Curve intersection search limit; select a smaller region');
   if(!overlaps(A.box,B.box))continue;
   const u=sub(A.b.p,A.a.p),v=sub(B.b.p,B.a.p),w=sub(B.a.p,A.a.p),n=cross(u,v),den=dot(n,n);
   if(den<=dot(u,u)*dot(v,v)*1e-14)continue;
   const x=Math.max(0,Math.min(1,dot(cross(w,v),n)/den)),y=Math.max(0,Math.min(1,dot(cross(w,u),n)/den));
   if(length(sub(add(A.a.p,mul(u,x)),add(B.a.p,mul(v,y))))<=pad)accept(A.a.t+(A.b.t-A.a.t)*x,B.a.t+(B.b.t-B.a.t)*y);
  }
 }
 const nodes:V[]=[],edges:NetEdge[]=[];
 const node=(p:V)=>{const i=nodes.findIndex(q=>length(sub(q,p))<=tolerance);return i>=0?i:nodes.push(p)-1};
 for(const span of spans){
  const d=span.def,ts=[...span.cuts].sort((a,b)=>a-b).filter((t,i,all)=>!i||length(sub(evaluateCurve(d,t),evaluateCurve(d,all[i-1])))>tolerance);
  for(let i=1;i<ts.length;i++){
   const def=sliceCurve(d,ts[i-1],ts[i]);
   const a=node(evaluateCurve(def,0)),b=node(evaluateCurve(def,1));if(a===b)throw Error('Closed curve span needs distinct endpoints');
   const duplicate=edges.find(e=>((e.a===a&&e.b===b)||(e.a===b&&e.b===a))&&[.25,.5,.75].every(t=>length(sub(sample(e.curve,e.a===a?t:1-t),evaluateCurve(def,t)))<=tolerance));if(duplicate){duplicate.sources.add(span.source);continue}
   edges.push({a,b,curve:definedCurve(def,'network boundary'),sources:new Set([span.source])})
  }
 }
 if(edges.length>1024)throw Error('Too many network intersections; select a smaller region');
 const adj=nodes.map(()=>[] as number[]);edges.forEach((e,i)=>{adj[e.a].push(i);adj[e.b].push(i)});
 const other=(i:number,v:number)=>edges[i].a===v?edges[i].b:edges[i].a;
 const active=new Set(edges.map((_,i)=>i)),degree=adj.map(a=>a.length),queue=degree.flatMap((d,i)=>d<2?[i]:[]);
 while(queue.length){const v=queue.pop()!;for(const i of adj[v])if(active.delete(i)){const w=other(i,v);if(--degree[w]===1)queue.push(w)}}
 const faces:number[][]=[],faceKeys=new Set<string>();
 const addFace=(ids:number[])=>{if(ids.length<2||ids.length>32)return;const key=[...ids].sort((a,b)=>a-b).join(',');if(!faceKeys.has(key)){faceKeys.add(key);faces.push(ids)}};
 const remaining=new Set(active);
 while(remaining.size){
  const first=remaining.values().next().value!,component:number[]=[],stack=[first];
  remaining.delete(first);
  while(stack.length){const i=stack.pop()!,e=edges[i];component.push(i);for(const v of [e.a,e.b])for(const j of adj[v])if(remaining.delete(j))stack.push(j)}
  const all=component.flatMap(i=>curveControls(curveDefinition(edges[i].curve))),origin=all[0],ref=all.find(p=>length(sub(p,origin))>tolerance);
  if(!ref)continue;const x=unit(sub(ref,origin)),third=all.find(p=>length(cross(x,sub(p,origin)))>tolerance);
  if(!third)continue;const f=frame(origin,x,sub(third,origin));
  const planar=all.every(p=>Math.abs(dot(sub(p,origin),f.z))<=tolerance);
  if(planar){
   const angle=(i:number,v:number)=>{const e=edges[i],d=sub(sample(e.curve,e.a===v?.0001:.9999),nodes[v]);return Math.atan2(dot(d,f.y),dot(d,f.x))};
   const sorted=adj.map((list,v)=>list.filter(i=>active.has(i)).sort((a,b)=>angle(a,v)-angle(b,v)));
   const visited=new Set<string>();
   for(const i of component)for(const from of [edges[i].a,edges[i].b]){
    if(visited.has(i+':'+from))continue;
    let ei=i,v=from,area=0;const cycle:number[]=[],seen=new Set<number>();
    for(let limit=0;limit<=component.length*2;limit++){
     const key=ei+':'+v;if(visited.has(key))break;visited.add(key);cycle.push(ei);seen.add(v);
     const e=edges[ei],forward=e.a===v,parameters=edgeSampleParameters(curveDefinition(e.curve),Math.max(tolerance,.0005),4);
     const path=(forward?parameters:parameters.slice().reverse()).map(t=>sub(sample(e.curve,t),origin));
     for(let k=1;k<path.length;k++)area+=dot(path[k-1],f.x)*dot(path[k],f.y)-dot(path[k],f.x)*dot(path[k-1],f.y);
     v=other(ei,v);const list=sorted[v],index=list.indexOf(ei);ei=list[(index+list.length-1)%list.length];
     if(ei===i&&v===from){if(area>tolerance*tolerance&&seen.size===cycle.length)addFace(cycle);break}
    }
   }
  }else{
   const allowed=new Set(component);
   for(const i of component){
    const {a,b}=edges[i],dist=new Map<number,number>([[b,0]]),q=[b];
    for(let k=0;k<q.length;k++){const v=q[k];if(dist.get(v)!>=31)continue;for(const j of adj[v])if(j!==i&&allowed.has(j)){const w=other(j,v);if(!dist.has(w)){dist.set(w,dist.get(v)!+1);q.push(w)}}}
    if(!dist.has(a))continue;
    let count=0;
    const trace=(v:number,path:number[])=>{if(count>128)throw Error('Ambiguous spatial network; select a smaller boundary set');if(v===b){count++;addFace([i,...path]);return}
     for(const j of adj[v])if(j!==i&&allowed.has(j)){const w=other(j,v);if(dist.get(w)===dist.get(v)!-1)trace(w,[...path,j])}
    };trace(a,[]);
   }
  }
 }
 if(!faces.length)throw Error('No closed regions found; connect endpoints or select a complete boundary');
 const incidence=new Map<number,number>();for(const face of faces)for(const i of face)incidence.set(i,(incidence.get(i)??0)+1);
 if([...incidence.values()].some(n=>n>2))throw Error('Ambiguous spatial faces; select only the curves bounding the intended patch');
 const used=new Set([...incidence.keys()].flatMap(i=>[...edges[i].sources]));
 // Ignore exterior overhangs of contributing curves, not unrelated open
 // inputs or unresolved active loops.
 if(curves.some((_,i)=>!used.has(i))||[...active].some(i=>!incidence.has(i)))throw Error('Some selected curves do not bound a region. Check their evaluated intersections or select only intended boundaries.');
 const patches=faces.map(ids=>{
  const face=ids.map(i=>edges[i].curve);
  if(face.length===2){const d=curveDefinition(face.shift()!);face.unshift(definedCurve(sliceCurve(d,0,.5)),definedCurve(sliceCurve(d,.5,1)))}
  return boundaryPatch(face,[],tolerance,method)
 });
 // Disconnected nested outlines would require a hole/trim, not two overlapping disks.
 for(const [i,a] of patches.entries())for(const b of patches.slice(i+1)){
  const nested=(outer:BoundarySurface,inner:BoundarySurface)=>{
   const chart=outer.definition.planar;if(!chart||!inner.definition.planar)return false;
   const {frame:f,min,size,outline}=chart;
   return inner.definition.edges.map(e=>evaluateCurve(e,0)).every(p=>{
    const q=sub(p,f.origin);if(Math.abs(dot(q,f.z))>tolerance)return false;
    const uv:DomainPoint=[(dot(q,f.x)-min[0])/size[0],(dot(q,f.y)-min[1])/size[1]],eps=tolerance/Math.min(...size);
    return insideOutline(outline,uv,eps)&&outline.every((a,j)=>{
     const b=outline[(j+1)%outline.length],e=dsub(b,a),p=dsub(uv,a),t=Math.max(0,Math.min(1,ddot(p,e)/ddot(e,e)));
     return Math.hypot(p[0]-e[0]*t,p[1]-e[1]*t)>eps
    })
   })
  };
  if(nested(a,b)||nested(b,a))throw Error('Nested closed regions need a hole or trim; select one outline at a time');
 }
 return patches;
}

export function patchNetwork(patches:BoundarySurface[]):BoundarySurface[]{
 if(!Array.isArray(patches)||patches.length<2||patches.some(p=>p.definition?.type!=='boundary'||!p.sourceCurves))throw Error('Select at least two directly authored boundary patches');
 const refs=new Map<Curve,{patch:number;edge:number}[]>();
 for(const [i,p] of patches.entries())for(const [j,c] of p.sourceCurves.entries()){
  const list=refs.get(c)??[];list.push({patch:i,edge:j});refs.set(c,list)
 }
 const defs=patches.map(p=>({...p.definition,ribbons:p.definition.edges.map(()=>null) as (SharedRibbon|null)[]}));
 const reports=patches.map(p=>p.definition.edges.map((_,i)=>({edge:i+1,requested:p.definition.modes[i],status:'Free boundary'})));
 for(const list of refs.values()){
  if(list.length===1)continue;
  if(list.length!==2||list[0].patch===list[1].patch)throw Error('Nonmanifold shared edge; select a two-sided patch group');
  const [a,b]=list,A=defs[a.patch],B=defs[b.patch];
  if(A.modes[a.edge]!=='smooth'||B.modes[b.edge]!=='smooth'){
   for(const q of list)reports[q.patch][q.edge].status=A.modes[a.edge]===B.modes[b.edge]?'Crease (G0)':'Conflicting requests; crease retained (G0)';
   continue;
  }
  for(const edge of [A.edges[a.edge],B.edges[b.edge]])for(const t of [.001,.05,.25,.5,.75,.95,.999,...curveBreaks(edge)]){const d=curveDerivative(edge,t);if(!d||length(d)<=curveTolerance)throw Error('Smooth edge requires regular tangent along boundary; split at sharp corners');}
  const bothSamePlane=A.planar&&B.planar&&Math.abs(dot(A.planar.frame.z,B.planar.frame.z))>1-1e-9;
  if(!bothSamePlane){A.planar=undefined;B.planar=undefined;}
   A.ribbons[a.edge]={otherCenter:B.center};
   B.ribbons[b.edge]={otherCenter:A.center}
  for(const q of list)reports[q.patch][q.edge].status='Matched tangent plane (G1); corner compatibility not guaranteed';
 }
 return patches.map((p,i)=>{
  const def=defs[i];
  for(let j=0;j<def.edges.length;j++)if(def.ribbons[j]){
   let incompatible=false;
   for(const end of [0,1]){
    const adjacent=end===0?(j+def.edges.length-1)%def.edges.length:(j+1)%def.edges.length;
    const tangent=curveDerivative(def.edges[adjacent],end===0?1:0);
    const n=boundaryEdgeNormal(def,j,end===0?.000001:.999999);
    if(!n||!tangent||length(tangent)<curveTolerance||Math.abs(dot(unit(tangent),n))>1e-3)incompatible=true;
   }
   if(incompatible)reports[i][j].status='G1 on regular seam; incompatible or singular corner tangent (endpoint excluded)';
   else reports[i][j].status='G1 on regular seam; corner derivatives undefined in polygon chart';
  }
  const q=boundaryResult(def,p.sourceCurves,p.edgeRules,p.directions);
  return {...q,properties:{...q.properties,continuity:reports[i]}}
 })
}


export type PatchHit={point:Point;parameter:number;chart:DomainPoint;residual:number};
export function intersectLinePatch(lineCurve:Curve,patch:Surface,tolerance=1e-5):{hits:PatchHit[];status:string;diagnostics:string[]}{
 if(!Number.isFinite(tolerance)||tolerance<1e-9||tolerance>.1)throw Error('Choose intersection tolerance from 1e-9 to .1 m');
 const lineDef=curveDefinition(lineCurve),def=surfaceDefinition(patch);
 if(lineDef.type!=='line'||def.type!=='boundary')throw Error('Choose an exact line segment and a boundary patch');
 const a=lineDef.start,d=sub(lineDef.end,a),len=length(d),hits:PatchHit[]=[],diagnostics:string[]=[];
 if(len<=curveTolerance)throw Error('Degenerate line');
 const record=(u:number,v:number,t:number,p:V,residual:number)=>{
  if(t< -tolerance/len||t>1+tolerance/len||hits.some(h=>Math.abs(h.parameter-t)*len<=2*tolerance))return;
  hits.push({point:point(...p),parameter:t,chart:[u,v],residual})
 };
 if(def.planar){
  const f=def.planar.frame,den=dot(f.z,d);
  if(Math.abs(den)<=len*1e-12)return {hits,status:'Parallel or coincident; no unique intersection',diagnostics:['Coincident segments are not supported']};
  const t=dot(f.z,sub(f.origin,a))/den,p=add(a,mul(d,t)),u=(dot(sub(p,f.origin),f.x)-def.planar.min[0])/def.planar.size[0],v=(dot(sub(p,f.origin),f.y)-def.planar.min[1])/def.planar.size[1];
  const outline=outlinePoints(def.edges,Math.min(.002,tolerance/4)).map(q=>[(dot(sub(q,f.origin),f.x)-def.planar!.min[0])/def.planar!.size[0],(dot(sub(q,f.origin),f.y)-def.planar!.min[1])/def.planar!.size[1]] as DomainPoint);
  if(insideOutline(outline,[u,v],tolerance/Math.min(...def.planar.size)))record(u,v,t,p,Math.abs(dot(f.z,sub(p,f.origin))));
  return {hits,status:hits.length?'Plane intersection; bounded by tolerance-sampled curves':'No intersection found in bounded plane',diagnostics:[]}
 }
 // Fixed coarse fan in the polygon chart; refine candidates by solving
 // S(u,v)=A+tD. Sampling cannot certify completeness (e.g. tangent hits).
 const boundary=def.edges.flatMap((e,i)=>edgeSampleParameters(e,Math.max(.0005,tolerance*4),8).slice(0,-1).map(t=>{const p=def.domain[i],q=def.domain[(i+1)%def.domain.length];return [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t] as DomainPoint}));
 type Node={uv:DomainPoint;p:V};
 const node=(uv:DomainPoint):Node=>({uv,p:boundaryPoint(def,...uv)});
 const origin=node([.5,.5]),layers=8,rings=Array.from({length:layers},(_,i)=>boundary.map(q=>node([.5+(q[0]-.5)*(i+1)/layers,.5+(q[1]-.5)*(i+1)/layers])));
 const seeds:{u:number;v:number;t:number}[]=[];
 function candidate(A:Node,B:Node,C:Node){
  const e=sub(B.p,A.p),f=sub(C.p,A.p),h=cross(d,f),det=dot(e,h);
  if(Math.abs(det)<1e-13)return;
  const q=sub(a,A.p),b=dot(q,h)/det,c=dot(d,cross(q,e))/det,t=dot(f,cross(q,e))/det;
  if(b< -1e-8||c< -1e-8||b+c>1+1e-8||t<0||t>1)return;
  seeds.push({u:A.uv[0]*(1-b-c)+B.uv[0]*b+C.uv[0]*c,v:A.uv[1]*(1-b-c)+B.uv[1]*b+C.uv[1]*c,t})
 }
 for(let j=0;j<boundary.length;j++){const k=(j+1)%boundary.length;candidate(origin,rings[0][j],rings[0][k]);for(let i=1;i<layers;i++){candidate(rings[i-1][j],rings[i][j],rings[i][k]);candidate(rings[i-1][j],rings[i][k],rings[i-1][k])}}
 for(const seed of seeds){
  let {u,v,t}=seed,success=false;
  for(let i=0;i<20;i++){
   const p=boundaryPoint(def,u,v),res=sub(add(a,mul(d,t)),p),error=length(res);
   if(error<=tolerance){record(u,v,t,p,error);success=true;break}
   const {u:du,v:dv}=boundaryPartials(def,u,v);if(!du||!dv)break;
   const w=mul(d,-1),det=dot(du,cross(dv,w));if(Math.abs(det)<1e-13)break;
   const step=[dot(res,cross(dv,w))/det,dot(du,cross(res,w))/det,dot(du,cross(dv,res))/det];
   let moved=false;for(let damping=1;damping>=1/128;damping/=2){
    const nu=u+step[0]*damping,nv=v+step[1]*damping,nt=t+step[2]*damping;
    if(nt<0||nt>1)continue;
    try{const np=boundaryPoint(def,nu,nv);if(length(sub(add(a,mul(d,nt)),np))<error){u=nu;v=nv;t=nt;moved=true;break}}catch{}
   }if(!moved)break;
  }
  if(!success)diagnostics.push('Candidate did not converge to requested tolerance')
 }
 hits.sort((a,b)=>a.parameter-b.parameter);
 diagnostics.push('Coarse candidate search is not a proof of all intersections; tangencies may be missed');
 return {hits,status:seeds.length?(hits.length?(diagnostics.length>1?'Partial convergence':'Refined intersections'):'No candidate converged'):'No candidate found (not proof of separation)',diagnostics}
}

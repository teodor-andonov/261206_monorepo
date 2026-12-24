// Small, browser-independent computational runtime. No DOM or app imports.
export type V = [number, number, number];
export type Quad = [V,V,V,V];
export type Primitive = {type:'point'|'line'|'quad';points:V[];color?:number;opacity?:number};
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
export type CurveDefinition =
 | {readonly type:'line';readonly start:V;readonly end:V}
 | {readonly type:'polyline';readonly vertices:readonly V[];readonly closed:boolean};
export type Curve = Value & {kind:'curve';points:V[];definition?:CurveDefinition};
export const curveTolerance=1e-8;
export type Frame={origin:V;x:V;y:V;z:V};
export type Plane = Value & {kind:'plane';p:V;axis:'XY'|'XZ'|'YZ'|'oriented';frame:Frame;width:number;height:number};
export type Loft = Value & {kind:'surface';lower:Curve;upper:Curve};
export type Guide={id:string;at:number};
export type Cell=Member&{corners:Quad;normal:V};
export type Grid=Omit<Value,'members'>&{kind:'collection';members:Cell[]};
export type Port={label:string;kind:'number'|'string'|'reference'|'json'|'references'|'placements'|'guides'|'objects'|'memberKeys';accept?:string[];options?:string[];default?:number|string|object};
export type Command={name:string;label:string;category:string;icon?:string;ports:Port[];memberOverride?:{argument:number;property:string;label:string};handle?:'point'|'vector';handles?:{label:string;mode:'point'|'vector'|'length';argument:number}[]};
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
function curve(points:V[],method:string):Curve{
 if(length(sub(points[0],points.at(-1)!))<1e-8)throw Error('Curve endpoints coincide');
 return {kind:'curve',points,geometry:[{type:'line',points}],properties:{method,length:points.slice(1).reduce((s,p,i)=>s+length(sub(p,points[i])),0)}};
}
const copyPoint=(p:V):V=>{if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))throw Error('Expected finite XYZ point');return [...p]};
function pathVertices(def:CurveDefinition):V[]{return def.type==='line'?[def.start,def.end]:[...def.vertices,...(def.closed?[def.vertices[0]]:[])]}
function pathLength(points:V[]){return points.slice(1).reduce((sum,p,i)=>sum+length(sub(p,points[i])),0)}
export function normalizedParameter(t:number){if(!Number.isFinite(t)||t< -1e-9||t>1+1e-9)throw Error('Curve parameter must lie in [0, 1]');return Math.max(0,Math.min(1,t))}
export function curveDefinition(c:Curve):CurveDefinition{
 if(c.definition)return c.definition;
 // Old project-authored sampled curves remain consumable as explicit polylines.
 return {type:'polyline',vertices:c.points,closed:false}
}
export function evaluateCurve(def:CurveDefinition,t:number):V{
 t=normalizedParameter(t);const points=pathVertices(def);
 if(def.type==='line')return mix(def.start,def.end,t);
 let remaining=pathLength(points)*t;
 for(let i=1;i<points.length;i++){const distance=length(sub(points[i],points[i-1]));if(remaining<=distance||i===points.length-1)return mix(points[i-1],points[i],distance>curveTolerance?Math.min(1,remaining/distance):0);remaining-=distance}
 return copyPoint(points[0])
}
export function tessellateCurve(def:CurveDefinition):V[]{return pathVertices(def).map(copyPoint)}
export function definedCurve(def:CurveDefinition,method:string=def.type):Curve{
 const points=tessellateCurve(def);
 if(points.length<2||points.slice(1).some((p,i)=>length(sub(p,points[i]))<=curveTolerance))throw Error('Curve contains a zero-length segment');
 return {kind:'curve',definition:def,points,geometry:[{type:'line',points}],properties:{method,length:pathLength(points)}}
}
export const line=(a:Point,b:Point):Curve=>definedCurve({type:'line',start:copyPoint(a.p),end:copyPoint(b.p)});
export function polyline(points:Point[],closure:'open'|'closed'='open'):Curve{
 if(!Array.isArray(points)||!['open','closed'].includes(closure)||points.length<(closure==='closed'?3:2))throw Error('Provide at least two ordered points (three for a closed polyline)');
 const vertices=points.map(p=>copyPoint(p.p));
 if(closure==='closed'&&length(sub(vertices[0],vertices.at(-1)!))<=curveTolerance)throw Error('Closed polyline closes automatically; do not repeat its first point');
 return definedCurve({type:'polyline',vertices,closed:closure==='closed'},'polyline '+closure)
}
export function chord(c:Curve):Curve{return line(point(...sample(c,0)),point(...sample(c,1)))}
export function mapCurveDefinition(def:CurveDefinition,transform:(p:V)=>V):CurveDefinition{
 return def.type==='line'?{type:'line',start:transform(def.start),end:transform(def.end)}:{type:'polyline',vertices:def.vertices.map(transform),closed:def.closed}
}
export function rail(a:Point,b:Point,c:Point):Curve{
 return curve(Array.from({length:33},(_,i)=>{const t=i/32;return mix(mix(a.p,b.p,t),mix(b.p,c.p,t),t)}),'quadratic control points');
}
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
export function sample(c:Curve,t:number):V{
 if(c.definition)return evaluateCurve(c.definition,t);
 const at=normalizedParameter(t)*(c.points.length-1),i=Math.min(c.points.length-2,Math.floor(at));
 return mix(c.points[i],c.points[i+1],at-i);
}
export const onLoft=(s:Loft,u:number,v:number):V=>mix(sample(s.lower,u),sample(s.upper,u),v);
export function loft(lower:Curve,upper:Curve):Loft{
 const s:Loft={kind:'surface',lower,upper,geometry:[]};
 s.geometry=Array.from({length:32},(_,i)=>({type:'quad',points:[onLoft(s,i/32,0),onLoft(s,(i+1)/32,0),onLoft(s,(i+1)/32,1),onLoft(s,i/32,1)],opacity:.25}));
 return s;
}
export function grid(surface:Loft,guides:Guide[]):Grid{
 if(guides.length<2||guides.length>100||new Set(guides.map(g=>g.id)).size!==guides.length||guides.some((g,i)=>!g.id||/[\/]/.test(g.id)||!Number.isFinite(g.at)||g.at<0||g.at>1||(i>0&&g.at<=guides[i-1].at)))throw Error('Guides must have unique IDs and increasing positions in [0,1]');
 return {kind:'collection',members:guides.slice(1).map((g,i)=>{
  const a=guides[i],corners:Quad=[onLoft(surface,a.at,0),onLoft(surface,g.at,0),onLoft(surface,g.at,1),onLoft(surface,a.at,1)];
  const normal=unit(cross(sub(corners[1],corners[0]),sub(corners[3],corners[0])));const id=a.id+'/'+g.id;
  return {id,kind:'cell',corners,normal,geometry:[{type:'quad',points:corners,opacity:.25}],properties:{span:length(sub(corners[1],corners[0])),u:(a.at+g.at)/2}};
 })};
}
export function extrudeQuad(corners:Quad,normal:V,depth:number,color:number):Primitive[]{
 positive(depth);const top=corners.map(p=>add(p,mul(normal,depth))) as Quad;
 return [{type:'quad',points:corners,color},{type:'quad',points:top,color},...corners.map((p,j):Primitive=>({type:'quad',points:[p,corners[(j+1)%4],top[(j+1)%4],top[j]],color}))];
}
export function isValue(value:unknown):value is Value{return !!value&&typeof value==='object'&&typeof (value as Value).kind==='string'}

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
export type PageItem={type:'view'|'table'|'text';ref?:string;text?:string;x:number;y:number;w:number;h:number};
export type Camera=Value&{kind:'camera';properties:{preset:'front'|'axon'}};
export function camera(preset:'front'|'axon'):Camera{
 if(!['front','axon'].includes(preset))throw Error('Use front or axon camera.');
 return {kind:'camera',properties:{preset}};
}
export function view(objects:string[],camera:Camera,colors:Record<string,number>):Value{
 if(!Array.isArray(objects)||objects.some(n=>typeof n!=='string')||camera?.kind!=='camera'||Object.values(colors).some(n=>!Number.isInteger(n)||n<0||n>0xffffff))throw Error('Invalid view settings');
 return {kind:'view',properties:{objects:[...new Set(objects)],camera,colors}};
}
export function page(title:string,items:PageItem[]):Value{
 if(typeof title!=='string'||!Array.isArray(items)||items.some(i=>!['view','table','text'].includes(i.type)||i.type!=='text'&&typeof i.ref!=='string'||i.type==='text'&&typeof i.text!=='string'||![i.x,i.y,i.w,i.h].every(Number.isFinite)||i.x<0||i.y<0||i.w<=0||i.h<=0||i.x+i.w>1.00001||i.y+i.h>1.00001))throw Error('Page placements must lie within normalized sheet bounds');
 return {kind:'page',properties:{title,items}};
}

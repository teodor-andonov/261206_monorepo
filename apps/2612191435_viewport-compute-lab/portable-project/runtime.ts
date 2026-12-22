// Small, browser-independent computational runtime. No DOM or app imports.
export type V = [number, number, number];
export type Quad = [V,V,V,V];
export type Primitive = {type:'point'|'line'|'quad';points:V[];color?:number;opacity?:number};
export type Member = {id:string;kind:string;geometry:Primitive[];properties:Record<string,unknown>;source?:string};
export type Value = {kind:string;geometry?:Primitive[];properties?:Record<string,unknown>;members?:Member[]};
export type Point = Value & {kind:'point';p:V};
export type Curve = Value & {kind:'curve';points:V[]};
export type Plane = Value & {kind:'plane';p:V;axis:'XY'|'XZ'|'YZ';width:number;height:number};
export type Loft = Value & {kind:'surface';lower:Curve;upper:Curve};
export type Guide={id:string;at:number};
export type Cell=Member&{corners:Quad;normal:V};
export type Grid=Omit<Value,'members'>&{kind:'collection';members:Cell[]};
export type Port={label:string;kind:'number'|'string'|'reference'|'json'|'references'|'placements'|'guides';accept?:string[];options?:string[];default?:number|string|object};
export type Command={name:string;label:string;category:string;ports:Port[];memberOverride?:{argument:number;property:string;label:string};handle?:'point'|'vector';handles?:{label:string;mode:'point'|'vector'|'length';argument:number}[]};
export const add=(a:V,b:V):V=>a.map((n,i)=>n+b[i]) as V;
export const sub=(a:V,b:V):V=>a.map((n,i)=>n-b[i]) as V;
export const mul=(a:V,s:number):V=>a.map(n=>n*s) as V;
export const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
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
export const line=(a:Point,b:Point):Curve=>curve([a.p,b.p],'line');
export function rail(a:Point,b:Point,c:Point):Curve{
 return curve(Array.from({length:33},(_,i)=>{const t=i/32;return mix(mix(a.p,b.p,t),mix(b.p,c.p,t),t)}),'quadratic control points');
}
const axes={XY:[2,0,1],XZ:[1,0,2],YZ:[0,1,2]} as const;
export function plane(origin:Point,axis:Plane['axis'],width:number,height:number):Plane{
 if(!axes[axis])throw Error('Unknown plane orientation');positive(width);positive(height);
 const [,u,v]=axes[axis];const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const p:V=[...origin.p];p[u]+=a*width/2;p[v]+=b*height/2;return p}) as Quad;
 return {kind:'plane',p:origin.p,axis,width,height,geometry:[{type:'quad',points:corners,opacity:.17}],properties:{axis,width,height}};
}
export function intersection(a:Plane,b:Plane):Curve{
 const [an,au,av]=axes[a.axis],[bn,bu,bv]=axes[b.axis];if(an===bn)throw Error('Planes must have different normals');
 const k=3-an-bn;
 const span=(p:Plane,i:number,u:number,v:number)=>{const r=i===u?p.width/2:i===v?p.height/2:0;return [p.p[i]-r,p.p[i]+r]};
 const [al,ah]=span(a,k,au,av),[bl,bh]=span(b,k,bu,bv),[amin,amax]=span(a,bn,au,av),[bmin,bmax]=span(b,an,bu,bv);
 const lo=Math.max(al,bl),hi=Math.min(ah,bh);if(lo>=hi||b.p[bn]<amin||b.p[bn]>amax||a.p[an]<bmin||a.p[an]>bmax)throw Error('No segment in bounded planes');
 const s:V=[0,0,0];s[an]=a.p[an];s[bn]=b.p[bn];s[k]=lo; const e:V=[...s];e[k]=hi;
 return curve([s,e],'intersection');
}
export function sample(c:Curve,t:number):V{
 const at=Math.max(0,Math.min(1,t))*(c.points.length-1),i=Math.min(c.points.length-2,Math.floor(at));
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
const ref=(label:string,...accept:string[]):Port=>({label,kind:'reference',accept});
const num=(label:string,value=0):Port=>({label,kind:'number',default:value});
export const geometryCommands:Command[]=[
 {name:'point',label:'Point',category:'Geometry',ports:[num('X'),num('Y'),num('Z')],handle:'point'},
 {name:'line',label:'Line through points',category:'Geometry',ports:[ref('Start','point'),ref('End','point')],handles:[{label:'Move start',mode:'point',argument:0},{label:'Move end',mode:'point',argument:1}]},
 {name:'rail',label:'Quadratic rail (3 control points)',category:'Geometry',ports:[ref('Start','point'),ref('Control','point'),ref('End','point')]},
 {name:'plane',label:'Bounded plane',category:'Geometry',ports:[ref('Origin','point'),{label:'Orientation',kind:'string',default:'XY',options:['XY','XZ','YZ']},num('Width',4),num('Height',3)],handles:[{label:'Move plane origin',mode:'point',argument:0}]},
 {name:'intersection',label:'Intersect bounded planes',category:'Geometry',ports:[ref('First plane','plane'),ref('Second plane','plane')]},
 {name:'loft',label:'Loft between curves',category:'Geometry',ports:[ref('First curve','curve'),ref('Second curve','curve')]},
 {name:'grid',label:'Divide surface by guides',category:'Collections',ports:[ref('Surface','surface'),{label:'Guides',kind:'guides',default:[{id:'left',at:0},{id:'middle',at:.5},{id:'right',at:1}]}]}
];
export function isValue(value:unknown):value is Value{return !!value&&typeof value==='object'&&typeof (value as Value).kind==='string'}

export function collectValues(exports:Record<string,unknown>):Record<string,Value>{
 const reserved=new Set(['display','groups','commands']);
 return Object.fromEntries(Object.entries(exports).flatMap(([name,v]):[string,Value][]=>{
  if(reserved.has(name))return [];
  if(isValue(v))return [[name,v]];
  if(typeof v==='number'||typeof v==='string'||typeof v==='boolean')return [[name,{kind:typeof v,properties:{value:v}}]];
  if(typeof v==='function')return [[name,{kind:'function',properties:{name:v.name}}]];
  return [];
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
export const representationCommands:Command[]=[
 {name:'camera',label:'Camera',category:'Views / Pages',ports:[{label:'Preset',kind:'string',default:'axon',options:['front','axon']}]},
 {name:'view',label:'View',category:'Views / Pages',ports:[{label:'Displayed objects',kind:'references',default:[]},{label:'Camera',kind:'reference',accept:['camera']},{label:'Display color overrides',kind:'json',default:{}}]},
 {name:'page',label:'Page',category:'Views / Pages',ports:[{label:'Title',kind:'string',default:'Untitled page'},{label:'Placements',kind:'placements',default:[]}]}
];

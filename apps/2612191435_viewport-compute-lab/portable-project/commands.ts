import {point,line,rail,loft,grid,onLoft,extrudeQuad,add,sub,mul,cross,length,unit,view,page,type V,type Value,type Point,type Curve,type Loft,type Grid,type Cell,type Member,type Primitive,type Quad,type Command,type Port,type Guide,type PageItem} from './runtime.ts';

type Vector=Value&{kind:'vector';p:V};
export function vector(x:number,y:number,z:number):Vector{
 const p:V=[x,y,z];if(!p.every(Number.isFinite)||length(p)<1e-8)throw Error('Direction must be nonzero');
 return {kind:'vector',p,geometry:[{type:'line',points:[[0,0,0],p]}],properties:{x,y,z}};
}
export function vectorLine(origin:Point,direction:Vector,distance:number):Curve{
 if(!Number.isFinite(distance)||distance<=0)throw Error('Positive length required');
 const result=line(origin,point(...add(origin.p,mul(unit(direction.p),distance))));
 return {...result,properties:{...result.properties,method:'vector line',distance}};
}
// General subdivision consumes any compatible sampled surface.
type NamedGuide=Guide&{primary?:boolean};
type GuideValue=Value&{guide:NamedGuide};
type GuideSet=Value&{guides:NamedGuide[]};
type Edge={id:string;a:V;b:V;axis:'vertical'|'cross';primary:boolean;normal:V};
type GuideGrid=Grid&{edges:Edge[];surface:Loft;bays:NamedGuide[];divisions:NamedGuide[]};
function guide(kind:string,id:string,at:number,primary=0):GuideValue{
 if(!id||id.includes('/')||!Number.isFinite(at)||at<0||at>1||![0,1].includes(primary))throw Error('Use a unique guide ID, position 0 to 1, and primary 0 or 1.');
 return {kind,guide:{id,at,primary:!!primary},properties:{id,at,primary:!!primary}};
}
export const bayGuide=(id:string,at:number,primary=0)=>guide('bayGuide',id,at,primary);
export const divisionGuide=(id:string,at:number)=>guide('divisionGuide',id,at);
function guideSet(kind:string,items:GuideValue[]):GuideSet{
 const guides=items.map(g=>g.guide).sort((a,b)=>a.at-b.at);
 if(guides.length<2||new Set(guides.map(g=>g.id)).size!==guides.length||guides.some((g,i)=>i&&g.at<=guides[i-1].at))throw Error('Use at least two distinct guide IDs and positions.');
 return {kind,guides,properties:{count:guides.length,guides}};
}
export const bayGuides=(...items:GuideValue[])=>guideSet('baySet',items);
export const divisionGuides=(...items:GuideValue[])=>guideSet('divisionSet',items);
function makeGrid(surface:Loft,bays:NamedGuide[],divisions:NamedGuide[]):GuideGrid{
 const members:Cell[]=[],edges=new Map<string,Edge>();
 function edge(id:string,a:V,b:V,axis:Edge['axis'],primary:boolean,normal:V){if(!edges.has(id))edges.set(id,{id,a,b,axis,primary,normal})}
 for(let j=1;j<divisions.length;j++)for(let i=1;i<bays.length;i++){
  const a=bays[i-1],b=bays[i],c=divisions[j-1],d=divisions[j];
  const corners:Quad=[onLoft(surface,a.at,c.at),onLoft(surface,b.at,c.at),onLoft(surface,b.at,d.at),onLoft(surface,a.at,d.at)];
  const normal=unit(cross(sub(corners[1],corners[0]),sub(corners[3],corners[0])));
  const id='F/'+[a.id,b.id,c.id,d.id].join('/');
  members.push({kind:'cell',id,corners,normal,geometry:[{type:'quad',points:corners,opacity:.22}],properties:{u:(a.at+b.at)/2,v:(c.at+d.at)/2,width:length(sub(corners[1],corners[0]))}});
  edge('U/'+[a.id,c.id,a.id,d.id].join('/'),corners[0],corners[3],'vertical',!!a.primary,normal);
  edge('U/'+[b.id,c.id,b.id,d.id].join('/'),corners[1],corners[2],'vertical',!!b.primary,normal);
  edge('W/'+[a.id,c.id,b.id,c.id].join('/'),corners[0],corners[1],'cross',false,normal);
  edge('W/'+[a.id,d.id,b.id,d.id].join('/'),corners[3],corners[2],'cross',false,normal);
 }
 return {kind:'collection',members,surface,bays,divisions,edges:[...edges.values()],properties:{count:members.length,edges:edges.size}};
}
export function guideGrid(surface:Loft,bays:GuideSet,divisions:GuideSet){return makeGrid(surface,bays.guides,divisions.guides)}
export function subdivide(surface:Loft,columns:number,rows:number){
 if(!Number.isInteger(columns)||!Number.isInteger(rows)||columns<1||rows<1||columns>40||rows>24)throw Error('Use 1–40 columns and 1–24 rows.');
 return makeGrid(surface,Array.from({length:columns+1},(_,i)=>({id:'b'+i,at:i/columns})),Array.from({length:rows+1},(_,i)=>({id:'d'+i,at:i/rows})));
}
type Field=Value&{kind:'field';attractor?:V;radius?:number;near:number;far:number};
export function gradientField(near:number,far:number):Field{
 if(![near,far].every(x=>Number.isFinite(x)&&x>=0))throw Error('Depth must be nonnegative');
 return {kind:'field',near,far,properties:{mode:'gradient',near,far}};
}
export function distanceField(attractor:Point,radius:number,near:number,far:number):Field{
 if(!Number.isFinite(radius)||radius<=0)throw Error('Radius must be positive');
 return {...gradientField(near,far),attractor:attractor.p,radius,properties:{mode:'distance',radius,near,far}};
}
const center=(q:Quad)=>mul(q.reduce((a,b)=>add(a,b),[0,0,0] as V),.25);
export function panelize(cells:Grid,field:Field|number):Value{
 const members=cells.members.map(c=>{
  const t=typeof field==='number'?0:field.attractor?Math.min(1,length(sub(center(c.corners),field.attractor))/field.radius!):Number(c.properties.u??0);
  const depth=typeof field==='number'?field:field.near+(field.far-field.near)*t;
  const q=c.corners.map(p=>add(center(c.corners),mul(sub(p,center(c.corners)),.95))) as Quad;
  return {id:c.id,kind:'panel',source:c.id,properties:{depthMm:depth*1000},geometry:extrudeQuad(q,c.normal,Math.max(.0001,depth),0x78abc9)};
 });
 return {kind:'collection',members,properties:{count:members.length}};
}
const ref=(label:string,...accept:string[]):Port=>({label,kind:'reference',accept});
const num=(label:string,value=0):Port=>({label,kind:'number',default:value});
const str=(label:string,value:string,options?:string[]):Port=>({label,kind:'string',default:value,options});
export const extraGeometryCommands:Command[]=[
 {name:'vector',label:'Vector',category:'Geometry',ports:[num('X',1),num('Y'),num('Z')],handle:'vector'},
 {name:'vectorLine',label:'Line from vector',category:'Geometry',ports:[ref('Origin','point'),ref('Direction','vector'),num('Length',2)],handles:[{label:'Move origin',mode:'point',argument:0},{label:'Rotate direction',mode:'vector',argument:1},{label:'Stretch length',mode:'length',argument:2}]},
 {name:'subdivide',label:'Subdivide surface',category:'Collections',ports:[ref('Surface','surface'),num('Columns',4),num('Rows',3)]},
 {name:'bayGuide',label:'Bay guide',category:'Collections',ports:[str('Guide ID','bay'),num('Position',.5),num('Primary (0 or 1)',0)]},
 {name:'divisionGuide',label:'Division guide',category:'Collections',ports:[str('Guide ID','division'),num('Position',.5)]},
 {name:'bayGuides',label:'Bay guide set',category:'Collections',ports:[ref('First guide','bayGuide'),ref('Second guide','bayGuide'),ref('Third guide','bayGuide')]},
 {name:'divisionGuides',label:'Division guide set',category:'Collections',ports:[ref('First guide','divisionGuide'),ref('Second guide','divisionGuide'),ref('Third guide','divisionGuide')]},
 {name:'guideGrid',label:'Subdivide surface by guide sets',category:'Collections',ports:[ref('Surface','surface'),ref('Bay guides','baySet'),ref('Division guides','divisionSet')]},
 {name:'distanceField',label:'Distance field',category:'Data / Analysis',ports:[ref('Attractor','point'),num('Radius',5),num('Near depth',.08),num('Far depth',.55)]},
 {name:'gradientField',label:'Local U gradient',category:'Data / Analysis',ports:[num('Start depth',.08),num('End depth',.55)]},
 {name:'panelize',label:'Panels from field',category:'Collections',ports:[ref('Cells','collection'),ref('Depth field','field')]}
];
export type {GuideGrid,Edge};

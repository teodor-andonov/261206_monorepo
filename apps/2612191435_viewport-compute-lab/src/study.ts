import {type Point,type Quad,type V,plus,minus,scale,length} from './geometry.ts';
import type {ReviewValue} from './study-review.ts';
import type {AssemblyValue} from './study-assembly.ts';
import type {Input,Operation} from './model.ts';

type Rail={kind:'rail';points:[V,V,V]};
export type Loft={kind:'loft';lower:Rail;upper:Rail};
export type Guide={kind:'bayGuide'|'divisionGuide';at:number;primary:boolean};
type NamedGuide=Guide & {name:string};
export type Guides={kind:'baySet'|'divisionSet';items:NamedGuide[]};
export type Vertex={id:string;point:V;guides:string[]};
export type Edge={id:string;axis:'vertical'|'cross'; a:Vertex;b:Vertex;guides:string[];primary:boolean;faces:string[]};
export type Face={id:string;corners:Quad;edges:string[];guides:string[]};
export type StudyGrid={kind:'studyGrid';loft:Loft;bays:NamedGuide[];divisions:NamedGuide[];vertices:Vertex[];edges:Edge[];faces:Face[]};
export type StudyValue=Rail|Loft|Guide|Guides|StudyGrid|AssemblyValue|ReviewValue;

export const input=(label:string,...kinds:Input['kinds']):Input=>({label,kinds,pick:true});
export const literal=(label:string,fallback:number|string):Input=>({label,kinds:[typeof fallback==='number'?'number':'string'],fallback});
function lerp(a:V,b:V,t:number):V{return plus(scale(a,1-t),scale(b,t));}
function curve(r:Rail,t:number):V{const [a,b,c]=r.points;return lerp(lerp(a,b,t),lerp(b,c,t),t);}
export function onLoft(l:Loft,u:number,v:number):V{return lerp(curve(l.lower,u),curve(l.upper,u),v);}
export function guidePath(l:Loft,g:Guide):V[]{
  return Array.from({length:g.kind==='bayGuide'?2:33},(_,i)=>g.kind==='bayGuide'?onLoft(l,g.at,i):onLoft(l,i/32,g.at));
}
export function guidePosition(l:Loft,g:Guide):V{
  return g.kind==='bayGuide'?onLoft(l,g.at,.5):onLoft(l,.5,g.at);
}
export function nearGuide(l:Loft,g:Guide,p:V){
  const dist=(at:number)=>length(minus(p,guidePosition(l,{...g,at})));
  let best=0;
  for(let i=1;i<=100;i++)if(dist(i/100)<dist(best))best=i/100;
  let a=Math.max(0,best-.01),b=Math.min(1,best+.01);
  for(let i=0;i<16;i++){const x=(a+a+b)/3,y=(a+b+b)/3;if(dist(x)<dist(y))b=y;else a=x;}
  return (a+b)/2;
}
function makeSet(kind:Guides['kind'],values:Guide[],refs:(string|undefined)[]):Guides{
  if(values.length<2||values.length>25)throw Error('A guide set needs 2 to 25 named guides.');
  const items=values.map((g,i)=>{
    const name=refs[i];if(!name)throw Error('A guide must be a named reference.');
    return {...g,name};
  }).sort((a,b)=>a.at-b.at);
  if(items.some((g,i)=>i&&g.at-items[i-1].at<.0001))throw Error('Guides in the same family must have different positions.');
  return {kind,items};
}
export function buildGrid(loft:Loft,bays:NamedGuide[],divisions:NamedGuide[]):StudyGrid{
  const vertices:Vertex[]=[],edges=new Map<string,Edge>(),faces:Face[]=[];
  const rows=divisions.map(d=>bays.map(b=>{
    const v={id:'V/'+b.name+'/'+d.name,point:onLoft(loft,b.at,d.at),guides:[b.name,d.name]};
    vertices.push(v);return v;
  }));
  function edge(axis:Edge['axis'],a:Vertex,b:Vertex,primary:boolean){
    const id=(axis==='vertical'?'U':'W')+'/'+a.id.slice(2)+'/'+b.id.slice(2);
    if(!edges.has(id))edges.set(id,{id,axis,a,b,primary,guides:[...new Set([...a.guides,...b.guides])],faces:[]});
    return edges.get(id)!;
  }
  for(let j=1;j<divisions.length;j++)for(let i=1;i<bays.length;i++){
    const a=rows[j-1][i-1],b=rows[j-1][i],c=rows[j][i],d=rows[j][i-1];
    const border=[edge('cross',a,b,false),edge('vertical',b,c,bays[i].primary),edge('cross',d,c,false),edge('vertical',a,d,bays[i-1].primary)];
    const guides=[bays[i-1].name,bays[i].name,divisions[j-1].name,divisions[j].name];
    const id='F/'+guides.join('/');
    border.forEach(e=>e.faces.push(id));
    faces.push({id,corners:[a.point,b.point,c.point,d.point],edges:border.map(e=>e.id),guides});
  }
  return {kind:'studyGrid',loft,bays,divisions,vertices,edges:[...edges.values()],faces};
}
function guide(kind:Guide['kind'],at:number,primary=0):Guide{
  if(at<0||at>1)throw Error('Guide position must be between 0 and 1.');
  if(primary!==0&&primary!==1)throw Error('Primary must be 0 or 1.');
  return {kind,at,primary:Boolean(primary)};
}
export const studyOps:Record<string,Operation>={
  rail:{label:'Rail from three points',result:'rail',group:'Façade',inputs:[input('Start','point'),input('Control','point'),input('End','point')],
    evaluate:a=>({kind:'rail',points:(a as Point[]).map(p=>p.p) as Rail['points']})},
  loft:{label:'Loft between rails',result:'loft',group:'Façade',inputs:[input('Lower rail','rail'),input('Upper rail','rail')],
    evaluate:([lower,upper])=>({kind:'loft',lower:lower as Rail,upper:upper as Rail})},
  bayGuide:{label:'Bay guide',result:'bayGuide',group:'Façade',inputs:[literal('Position',.5),literal('Primary (0 or 1)',0)],
    evaluate:([a,b])=>guide('bayGuide',a as number,b as number)},
  divisionGuide:{label:'Division guide',result:'divisionGuide',group:'Façade',inputs:[literal('Position',.5)],
    evaluate:([a])=>guide('divisionGuide',a as number)},
  bayGuides:{label:'Bay guides',result:'baySet',group:'Façade',inputs:[input('First guide','bayGuide'),input('Second guide','bayGuide')],
    extra:input('Bay guide','bayGuide'),evaluate:(a,r)=>makeSet('baySet',a as Guide[],r)},
  divisionGuides:{label:'Division guides',result:'divisionSet',group:'Façade',inputs:[input('First guide','divisionGuide'),input('Second guide','divisionGuide')],
    extra:input('Division guide','divisionGuide'),evaluate:(a,r)=>makeSet('divisionSet',a as Guide[],r)},
  guideGrid:{label:'Subdivide loft by guides',result:'studyGrid',group:'Façade',inputs:[input('Loft','loft'),input('Bay guides','baySet'),input('Division guides','divisionSet')],
    evaluate:([loft,bays,divs])=>buildGrid(loft as Loft,(bays as Guides).items,(divs as Guides).items)}
};
export const railPath=(r:Rail):V[]=>Array.from({length:33},(_,i)=>curve(r,i/32));

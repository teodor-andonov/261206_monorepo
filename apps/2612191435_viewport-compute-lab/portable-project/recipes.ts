import {extrudeQuad,length,sub,type Grid,type Cell,type Value,type Command} from './runtime.ts';
// This belongs to the project, not the application. Edit or replace it freely.
export function depthRule(_cell:Cell,defaultMm:number){return defaultMm}
export function makePanels(cells:Grid,defaultMm:number,overrides:Record<string,number>):Value{
 const keys=new Set(cells.members.map(c=>c.id));
 const missing=Object.keys(overrides).filter(k=>!keys.has(k));
 return {kind:'collection',properties:{count:cells.members.length,unresolved:missing},members:cells.members.map(cell=>{
   const depthMm=overrides[cell.id]??depthRule(cell,defaultMm);
   const width=length(sub(cell.corners[1],cell.corners[0]));
   return {id:cell.id,source:cell.id,kind:'panel',properties:{depthMm,width,material:'blue glass'},geometry:extrudeQuad(cell.corners,cell.normal,depthMm/1000,0x78abc9)};
 })};
}
export function summarizePanels(panels:Value,thresholdMm:number):Value{
 const rows=(panels.members??[]).map(p=>({id:p.id,depthMm:Number(p.properties.depthMm),width:Number(p.properties.width),aboveThreshold:Number(p.properties.depthMm)>thresholdMm}));
 return {kind:'table',properties:{rows,thresholdMm,totalDepthMm:rows.reduce((s,p)=>s+p.depthMm,0),count:rows.length}};
}
// Optional UI descriptors; the recipe evaluates without these.
export const panelCommands:Command[]=[
 {name:'makePanels',label:'Build panels',category:'Project recipes',ports:[{label:'Cells',kind:'reference',accept:['collection']},{label:'Default depth (mm)',kind:'number',default:200},{label:'Depth overrides',kind:'json',default:{}}],memberOverride:{argument:2,property:'depthMm',label:'Depth override (mm)'}},
 {name:'summarizePanels',label:'Panel analysis',category:'Data / Analysis',ports:[{label:'Panel collection',kind:'reference',accept:['collection']},{label:'Threshold (mm)',kind:'number',default:250}]}
];

// Project-level façade functions; this module can be replaced without changing the application.
import {point,rail,loft,onLoft,add,mul,cross,unit,view,page,type Loft,type Primitive,type V,type Quad,type Member,type Port,type PageItem} from './runtime.ts';
import type {GuideGrid,Edge} from './commands.ts';
export function facade(width:number,height:number,bow:number,x:number,z:number):Loft{
 if(width<=0||height<=0)throw Error('Positive façade dimensions required');
 const bottom=rail(point(x-width/2,0,z),point(x,0,z+2*bow),point(x+width/2,0,z));
 const top=rail(point(x-width/2,height,z),point(x,height,z+2*bow),point(x+width/2,height,z));
 return loft(bottom,top);
}
type Selection=Value&{grid:GuideGrid;ids:string[]};
function members(kind:string,grid:GuideGrid,ids:string[]):Selection{
 const valid=new Set(kind==='faceSet'?grid.members.map(c=>c.id):grid.edges.filter(e=>e.axis==='vertical').map(e=>e.id));
 return {kind,grid,ids:ids.filter(id=>valid.has(id)),properties:{ids:ids.filter(id=>valid.has(id)),unresolved:ids.filter(id=>!valid.has(id))}};
}
export const opaqueFaces=(grid:GuideGrid,ids:string[])=>members('faceSet',grid,ids);
export const pickEdges=(grid:GuideGrid,ids:string[])=>members('edgeSet',grid,ids);
export function edgeRule(grid:GuideGrid,rule:string):Selection{
 if(!['none','primary','all'].includes(rule))throw Error('Choose none, primary or all.');
 return members('edgeSet',grid,grid.edges.filter(e=>e.axis==='vertical'&&(rule==='all'||rule==='primary'&&e.primary)).map(e=>e.id));
}
const makeCollection=(members:Member[]):Value=>({kind:'collection',members,properties:{count:members.length}});
const center=(q:Quad)=>mul(q.reduce((s,p)=>add(s,p),[0,0,0] as V),.25);
export function glazing(selection:Selection):Value{
 return makeCollection(selection.grid.members.map(c=>{
  const opaque=selection.ids.includes(c.id),q=c.corners.map(p=>add(center(c.corners),mul(sub(p,center(c.corners)),.992))) as Quad;
  return {id:'panel/'+c.id,source:c.id,kind:'panel',properties:{material:opaque?'opaque':'glazed'},geometry:[{type:'quad',points:q,color:opaque?0xd5c6a8:0x89b6c6}]};
 }));
}
function bar(e:Edge,width:number,depth:number,offset:number,color:number,trim=0):Primitive[]{
 const axis=unit(sub(e.b,e.a)),side=unit(cross(axis,e.normal)),normal=unit(cross(side,axis));
 const a=add(e.a,add(mul(axis,Math.min(length(sub(e.b,e.a))*.4,trim)),mul(normal,offset)));
 const b=add(e.b,add(mul(axis,-Math.min(length(sub(e.b,e.a))*.4,trim)),mul(normal,offset)));
 const q:Quad=[add(a,mul(side,-width/2)),add(b,mul(side,-width/2)),add(b,mul(side,width/2)),add(a,mul(side,width/2))];
 return extrudeQuad(q,normal,depth,color);
}
function size(n:number){if(!Number.isFinite(n)||n<=0||n>2)throw Error('Use a positive dimension no greater than 2 metres.');return n}
export function framing(grid:GuideGrid,width:number):Value{
 size(width);return makeCollection(grid.edges.map(e=>{const kind=e.axis==='vertical'?'mullion':'transom';return {id:kind+'/'+e.id,source:e.id,kind,properties:{width,material:'metal'},geometry:bar(e,width,width*1.55,-width*1.1,0x546276,kind==='transom'?width/2:0)}}));
}
export function fins(selection:Selection,depth:number):Value{
 size(depth);return makeCollection(selection.grid.edges.filter(e=>selection.ids.includes(e.id)).map(e=>({id:'fin/'+e.id,source:e.id,kind:'fin',properties:{depth,material:'metal'},geometry:bar(e,.032,depth,.012,0xb4602d)})));
}
export function capping(grid:GuideGrid,width:number):Value{
 size(width);const edges=grid.edges.filter(e=>e.axis==='cross'&&e.id.endsWith('/'+grid.divisions.at(-1)!.id));
 return makeCollection([{id:'cap/top',kind:'cap',properties:{width,material:'metal'},geometry:edges.flatMap(e=>bar(e,width,width*.3,width*.15,0x353c48))}]);
}
export function assemble(...parts:Value[]):Value{
 const result=new Map<string,Member>();for(const part of parts)for(const member of part.members??[])result.set(member.id,member);
 return makeCollection([...result.values()]);
}
export function measureFlatness(panels:Value):Value{
 const rows=(panels.members??[]).filter(m=>m.properties.material==='glazed').map(m=>{
  const q=m.geometry[0].points as Quad;return {id:m.id,flatnessMm:cornerFlatness(q)};
 });
 return {kind:'table',properties:{rows,count:rows.length}};
}
export function assessFlatness(measurements:Value,thresholdMm:number):Value{
 if(!Number.isFinite(thresholdMm)||thresholdMm<0)throw Error('Nonnegative threshold required');
 const rows=(measurements.properties?.rows as {id:string;flatnessMm:number|null}[]).map(r=>({...r,aboveThreshold:r.flatnessMm!==null&&r.flatnessMm>thresholdMm}));
 return {kind:'table',properties:{rows,thresholdMm,count:rows.length,flagged:rows.filter(r=>r.aboveThreshold).length}};
}
export function studyView(assemblyName:string,assessment:Value,camera:'front'|'axon',colors:string):Value{
 if(!['material','flatness'].includes(colors))throw Error('Choose material or flatness.');
 const rows=assessment.properties?.rows as {id:string;flatnessMm:number|null;aboveThreshold:boolean}[];
 return view([assemblyName],camera,colors==='flatness'?Object.fromEntries(rows.map(r=>[assemblyName+'/'+r.id,r.flatnessMm===null?0xaf85c7:r.aboveThreshold?0xe47745:0x4e9e95])):{});
}
type Placement=Value&{item:PageItem};
export function viewPlacement(name:string,x:number,y:number,w:number,h:number):Placement{
 const item:PageItem={type:'view',ref:name,x,y,w,h};page('',[item]);return {kind:'placement',item,properties:{...item}};
}
export function reviewPage(a:Placement,b:Placement,tableName:string,title:string):Value{
 return page(title,[a.item,b.item,{type:'table',ref:tableName,x:.04,y:.61,w:.92,h:.34}]);
}
const ref=(label:string,...accept:string[]):Port=>({label,kind:'reference',accept});
const num=(label:string,value:number):Port=>({label,kind:'number',default:value});
const str=(label:string,value:string,options?:string[]):Port=>({label,kind:'string',default:value,options});
const arr=(label:string):Port=>({label,kind:'json',default:[]});
export const facadeCommands:Command[]=[
 {name:'facade',label:'Curved façade surface',category:'Project recipes',ports:[num('Width',6),num('Height',3.6),num('Bow',1.2),num('X',0),num('Z',-7)]},
 {name:'opaqueFaces',label:'Opaque face assignments',category:'Project recipes',ports:[ref('Grid','collection'),arr('Face IDs')]},
 {name:'pickEdges',label:'Picked fin edges',category:'Project recipes',ports:[ref('Grid','collection'),arr('Edge IDs')]},
 {name:'edgeRule',label:'Rule-based fin edges',category:'Project recipes',ports:[ref('Grid','collection'),str('Rule','primary',['none','primary','all'])]},
 {name:'glazing',label:'Glazed and opaque panels',category:'Project recipes',ports:[ref('Assignments','faceSet')]},
 {name:'framing',label:'Mullions and transoms',category:'Project recipes',ports:[ref('Grid','collection'),num('Member width',.075)]},
 {name:'fins',label:'Fins along edges',category:'Project recipes',ports:[ref('Edges','edgeSet'),num('Fin depth',.35)]},
 {name:'capping',label:'Continuous top capping',category:'Project recipes',ports:[ref('Grid','collection'),num('Cap width',.22)]},
 {name:'assemble',label:'Collect façade parts',category:'Project recipes',ports:[ref('First parts','collection'),ref('Second parts','collection')]},
 {name:'measureFlatness',label:'Measure glazing flatness',category:'Data / Analysis',ports:[ref('Panels','collection')]},
 {name:'assessFlatness',label:'Assess glazing flatness',category:'Data / Analysis',ports:[ref('Measurements','table'),num('Cutoff (mm)',24)]},
 {name:'studyView',label:'Analysis view',category:'Views / Pages',ports:[str('Assembly name','assembly'),ref('Assessment','table'),str('Camera','axon',['front','axon']),str('Colors','flatness',['material','flatness'])]},
 {name:'viewPlacement',label:'Place view on page',category:'Views / Pages',ports:[str('View name','facadeView'),num('Left',.04),num('Top',.06),num('Width',.43),num('Height',.48)]},
 {name:'reviewPage',label:'Compose review page',category:'Views / Pages',ports:[ref('First placement','placement'),ref('Second placement','placement'),str('Table name','assessment'),str('Title','Review page')]}
];

export function cornerFlatness(q:Quad):number|null{
  const origin=mul(q.reduce((a,b)=>add(a,b),[0,0,0] as V),.25);
  const vertices=q.map(p=>sub(p,origin));
  const cov=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>vertices.reduce((sum,v)=>sum+v[i]*v[j],0)));
  const trace=cov[0][0]+cov[1][1]+cov[2][2];
  if(!Number.isFinite(trace)||trace<1e-20)return null;
  const vectors:number[][]=[[1,0,0],[0,1,0],[0,0,1]];
  for(let i=0;i<18;i++){
    let p=0,r=1;
    for(const [a,b] of [[0,2],[1,2]])if(Math.abs(cov[a][b])>Math.abs(cov[p][r])){p=a;r=b;}
    const cross=cov[p][r];if(Math.abs(cross)<trace*1e-14)break;
    const a=cov[p][p],b=cov[r][r],theta=.5*Math.atan2(2*cross,b-a),c=Math.cos(theta),s=Math.sin(theta);
    cov[p][p]=c*c*a-2*c*s*cross+s*s*b;cov[r][r]=s*s*a+2*c*s*cross+c*c*b;cov[p][r]=cov[r][p]=0;
    for(let j=0;j<3;j++){
      if(j!==p&&j!==r){
        const v=cov[j][p],w=cov[j][r];cov[j][p]=cov[p][j]=c*v-s*w;cov[j][r]=cov[r][j]=s*v+c*w;
      }
      const x=vectors[j][p],y=vectors[j][r];vectors[j][p]=c*x-s*y;vectors[j][r]=s*x+c*y;
    }
  }
  const [lo,mid]=[0,1,2].sort((a,b)=>cov[a][a]-cov[b][b]);
  if(cov[mid][mid]<trace*1e-12)return null;
  const normal=vectors.map(row=>row[lo]) as V;
  return Math.max(...vertices.map(p=>Math.abs(p.reduce((s,v,i)=>s+v*normal[i],0))))*1000;
}

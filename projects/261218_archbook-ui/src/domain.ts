export type Panel = {id:string; moduleId:string; name:string; row:number; column:number; material:string; tags:string[]; visible:boolean; width:number; height:number; position:[number,number,number]; rotation:number};
export type Module = {id:string;name:string;draft:string;parameters:{radius:number;levels:number;columns:number}};
export type Model = {id:string;name:string;modules:Module[]};
export type View = {id:string;name:string;modelId:string};
export type ElementBase={id:string;x:number;y:number;width:number;height:number};
export type ViewElement=ElementBase&{kind:"view";viewId:string};
export type TextElement=ElementBase&{kind:"text";text:string;fontSize:number};
export type ShapeElement=ElementBase&{kind:"shape";fill:string};
export type CompositionElement=ViewElement|TextElement|ShapeElement;
export type Composition={id:string;name:string;width:number;height:number;elements:CompositionElement[]};
export type Project = {name:string;models:Model[];objects:Panel[];views:View[];compositions:Composition[]};
export const initialDraft="// Curved facade — source draft (not executed)\nexport const parameters = { radius: 14, levels: 6, columns: 24 };\n\n// The visible facade is a fixed demonstration fixture.\n// A future model engine would evaluate this module.\n";
export const moduleId="facade";
export function createProject(columns=24,levels=6):Project{
  const radius=14,objects:Panel[]=[];
  for(let row=0;row<levels;row++)for(let column=0;column<columns;column++){
    const a=-1.1+(column+.5)*2.2/columns;
    const id="P-"+String(row+1).padStart(2,"0")+"-"+String(column+1).padStart(2,"0");
    objects.push({id,moduleId,name:"Panel "+id.slice(2),row:row+1,column:column+1,material:column%5===0?"Aluminium":"Glass",tags:[row===0?"Ground":"Typical",column%5===0?"Opaque":"Transparent"],visible:true,width:radius*2.2/columns*.93,height:1.8,position:[radius*Math.sin(a),(row+.5)*2,radius*(Math.cos(a)-.8)],rotation:a});
  }
  return {name:"Arc Pavilion",models:[{id:"envelope",name:"Envelope",modules:[{id:moduleId,name:"Curved facade",draft:initialDraft,parameters:{radius,levels,columns}}]}],objects,views:[{id:"perspective",name:"Perspective",modelId:"envelope"},{id:"elevation",name:"Elevation",modelId:"envelope"}],compositions:[{id:"a01",name:"A01 · Envelope study",width:840,height:594,elements:[{id:"title",kind:"text",x:50,y:38,width:730,height:44,text:"ARC PAVILION / ENVELOPE",fontSize:26},{id:"subtitle",kind:"text",x:50,y:90,width:720,height:24,text:"Facade study  ·  schematic views  ·  A01",fontSize:13},{id:"elevation-view",kind:"view",x:50,y:145,width:740,height:290,viewId:"elevation"},{id:"rule",kind:"shape",x:50,y:495,width:740,height:1,fill:"#444444"},{id:"note",kind:"text",x:50,y:514,width:740,height:40,text:"01  /  Study drawing   —   not to scale",fontSize:13}]}]};
}
export function selectIds(current:string[],id:string|null,additive=false):string[]{if(!id)return additive?current:[];return additive?(current.includes(id)?current.filter(x=>x!==id):[...current,id]):[id]}
export function editObjects(project:Project,ids:string[],patch:Partial<Pick<Panel,"name"|"material"|"tags"|"visible">>):Project{const keys=new Set(ids);return {...project,objects:project.objects.map(p=>keys.has(p.id)?{...p,...patch}:p)}}
export function editParameter(project:Project,id:string,key:keyof Module["parameters"],value:number):Project{if(!Number.isFinite(value)||value<=0)return project;return {...project,models:project.models.map(m=>({...m,modules:m.modules.map(x=>x.id===id?{...x,parameters:{...x.parameters,[key]:value}}:x)}))}}

export function editDraft(project:Project,id:string,draft:string):Project{return {...project,models:project.models.map(m=>({...m,modules:m.modules.map(mod=>mod.id===id?{...mod,draft}:mod)}))}}
export type ElementPatch=Partial<ElementBase&{viewId:string;text:string;fontSize:number;fill:string}>;
export function editElement(project:Project,compositionId:string,id:string,patch:ElementPatch):Project{
  return {...project,compositions:project.compositions.map(c=>c.id!==compositionId?c:{...c,elements:c.elements.map(e=>{
    if(e.id!==id)return e;
    const geometry={x:patch.x??e.x,y:patch.y??e.y,width:Math.max(1,patch.width??e.width),height:Math.max(1,patch.height??e.height)};
    if(!Object.values(geometry).every(Number.isFinite))return e;
    if(e.kind==="view")return {...e,...geometry,viewId:project.views.some(v=>v.id===patch.viewId)?patch.viewId!:e.viewId};
    if(e.kind==="text")return {...e,...geometry,text:patch.text??e.text,fontSize:Math.max(8,Math.min(80,patch.fontSize??e.fontSize))};
    return {...e,...geometry,fill:patch.fill??e.fill};
  })})}
}
export function addElement(project:Project,compositionId:string,kind:CompositionElement["kind"],id:string):Project{
  const base={id,x:70,y:130,width:180,height:70};
  const element:CompositionElement=kind==="view"?{...base,kind,viewId:project.views[0].id,width:320,height:180}:kind==="text"?{...base,kind,text:"New text",fontSize:16}:{...base,kind,fill:"#d3d6d7"};
  return {...project,compositions:project.compositions.map(c=>c.id===compositionId?{...c,elements:[...c.elements,element]}:c)}
}
export function removeElement(project:Project,compositionId:string,id:string):Project{return {...project,compositions:project.compositions.map(c=>c.id===compositionId?{...c,elements:c.elements.filter(e=>e.id!==id)}:c)}}

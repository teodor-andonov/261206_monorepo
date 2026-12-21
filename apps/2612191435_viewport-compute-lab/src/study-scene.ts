import {type Quad,type V,plus,scale} from './geometry.ts';
import {type Model} from './model.ts';
import {memberColor,type MemberSet,type Parts} from './study-assembly.ts';
import {guidePath,railPath,onLoft,type StudyGrid} from './study.ts';
export type StudyPick={name:string;member?:string};
export type Mark={pick:StudyPick;points:V[];shape:'line'|'face'|'point'|'solid';color:number;faces?:{quad:Quad;color:number}[];opacity?:number;label?:string};
export type StudyFocus={guides:boolean;edges:boolean;vertices:boolean; gridOnly?:boolean; highlight?:Set<string>;memberMode?:{kind:MemberSet['kind'];ids:Set<string>}};
export const grids=(m:Model)=>[...m.entries.values()].flatMap(e=>typeof e.value==='object'&&e.value.kind==='studyGrid'?[{name:e.name,grid:e.value}]:[]);
export const center=(q:Quad)=>scale(q.reduce((a,b)=>plus(a,b),[0,0,0] as V),.25);
export function studyMarks(m:Model,selected:StudyPick|undefined,opts:StudyFocus,picking:Set<string>|undefined):Mark[]{
  const marks:Mark[]=[];
  const group=grids(m);
  const index=group.find(({name})=>name===selected?.name)??group[0];
  const loft=index?.grid.loft??[...m.entries.values()].map(e=>e.value).find((v):v is import('./study.ts').Loft=>typeof v==='object'&&v.kind==='loft');
  const selectedSet=m.entries.get(selected?.name??'')?.value;
  const setGuides=typeof selectedSet==='object'&&(selectedSet.kind==='baySet'||selectedSet.kind==='divisionSet')?new Set(selectedSet.items.map(g=>g.name)):undefined;
  function mark(pick:StudyPick,points:V[],shape:Mark['shape'],color:number,opacity=1,label?:string){
    marks.push({pick,points,shape,color:selected?.name===pick.name&&selected.member===pick.member?0x438dff:color,opacity,label});
  }
  const gridLofts=new Set([...m.entries.values()].filter(e=>e.op==='guideGrid').map(e=>e.args[0].target));
  const usedRails=new Set([...m.entries.values()].filter(e=>gridLofts.has(e.name)).flatMap(e=>e.args.map(a=>a.target)));
  for(const e of m.entries.values()){
    const v=e.value;if(typeof v!=='object')continue;
    if(v.kind==='rail'&&(!index||!usedRails.has(e.name)||opts.guides||selected?.name===e.name||picking?.has(e.name)))mark({name:e.name},railPath(v),'line',0xc46a36,1,e.name);
    if(v.kind==='loft'&&(!index||!gridLofts.has(e.name)||picking?.has(e.name)||selected?.name===e.name)){
      for(let i=0;i<32;i++){
        const a=i/32,b=(i+1)/32;
        mark({name:e.name},[onLoft(v,a,0),onLoft(v,b,0),onLoft(v,b,1),onLoft(v,a,1)],'face',0x8a9cbd,.16);
      }
    }
    if((v.kind==='bayGuide'||v.kind==='divisionGuide')&&loft&&(picking?.has(e.name)||selected?.name===e.name||setGuides?.has(e.name)||opts.guides&&
      [...(index?.grid.bays??[]),...(index?.grid.divisions??[])].some(g=>g.name===e.name))){
      mark({name:e.name},guidePath(loft,v),'line',v.kind==='bayGuide'?0x3a8d80:0xcc8640,.8,selected?.name===e.name?e.name:undefined);
    }
  }
  const components=[...m.entries.values()].filter(e=>typeof e.value==='object'&&e.value.kind==='studyParts');
  const shownFins=new Set<string>();
  if(!opts.memberMode)for(const entry of components){
    const parts=entry.value as Parts;
    if(opts.gridOnly&&parts.gridName===selected?.name)continue;
    for(const part of parts.pieces){
      const key=parts.gridName+'|'+part.id;
      if(part.role==='fin'&&shownFins.has(key))continue;
      if(part.role==='fin')shownFins.add(key);
      const highlight=opts.highlight?.has(part.source)&&part.role==='glazed';
      const active=selected?.name===entry.name&&selected.member===part.id;
      marks.push({pick:{name:entry.name,member:part.id},shape:'solid',points:[],color:0,
        faces:part.quads.map(quad=>({quad,color:active?0x438dff:highlight?0xff8957:memberColor(part.role,quad)}))});
    }
  }
  for(const {name,grid} of group) {
    const local=components.some(p=>(p.value as Parts).gridName===name);
    if(!local||opts.gridOnly&&selected?.name===name||opts.memberMode?.kind==='faceSet')for(const f of grid.faces)
      mark({name,member:f.id},f.corners,'face',opts.memberMode?.ids.has(f.id)?0xf2a643:0x8aabc1,opts.memberMode?.ids.has(f.id)?1:.47);
    if((!local&&opts.edges)||opts.gridOnly&&selected?.name===name&&opts.edges||opts.memberMode?.kind==='edgeSet')for(const e of grid.edges)
      if(!opts.memberMode||opts.memberMode.kind==='edgeSet'&&e.axis==='vertical')
        mark({name,member:e.id},[e.a.point,e.b.point],'line',opts.memberMode?.ids.has(e.id)?0xf2a643:0x566980,.9);
    if(opts.vertices) for(const v of grid.vertices)mark({name,member:v.id},[v.point],'point',0xc8913c);
  }
  return marks;
}
export function lookup(grid:StudyGrid,id:string){
  return grid.faces.find(x=>x.id===id)??grid.edges.find(x=>x.id===id)??grid.vertices.find(x=>x.id===id);
}

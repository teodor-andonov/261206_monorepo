import type {Evaluation} from './portable-eval.ts';
import {memberEntries,selectionEntries,isMemberSelection,pathKey,memberAt,type Camera,type PageItem,type Primitive,type Value,type V} from '../portable-project/core.ts';
import type {Pick} from './viewport.ts';
import {dataReferences,occurrencePicks} from './data-references.ts';
import {visibilityRules,visibleAt,rootsForVisibility} from './visibility.ts';
import type {FocusRole} from './focus-model.ts';
export type Mark={pick:Pick;occurrences?:Pick[];provenance?:Pick[];primitive:Primitive;label?:string;sourcePrimitive?:Primitive;selectable?:boolean;selected?:boolean;selectedAddress?:Pick;focusRole?:'target'|'context'|FocusRole};
export type ViewSettings={objects:string[];camera:string;colors:Record<string,number>;name?:string;temporary?:boolean};
export function viewSettings(v:Value|undefined,name=''):ViewSettings|undefined{
 if(v?.kind!=='view')return;const p=v.properties;return {name,objects:p?.objects as string[]??[],camera:(p?.camera as Camera|undefined)?.properties?.preset??'axon',colors:p?.colors as Record<string,number>??{}};
}
const projections=new WeakMap<Evaluation,Map<string,Mark[]>>();
export const projectionMetrics={misses:0,hits:0,empty:0,computeMs:0};
export function viewMarks(e:Evaluation,settings:ViewSettings):Mark[]{
 if(!settings.objects.length&&!(!settings.temporary&&e.visibility?.[settings.name??'']?.show?.length)){projectionMetrics.empty++;return []}
 const key=JSON.stringify([settings.name,settings.temporary,settings.objects,settings.colors]);let cache=projections.get(e);if(!cache){cache=new Map();projections.set(e,cache)}const previous=cache.get(key);if(previous){cache.delete(key);cache.set(key,previous);projectionMetrics.hits++;return previous}
 const start=performance.now(),result=projectMarks(e,settings);projectionMetrics.computeMs+=performance.now()-start;projectionMetrics.misses++;cache.set(key,result);if(cache.size>12)cache.delete(cache.keys().next().value!);return result
}
function projectMarks(e:Evaluation,settings:ViewSettings):Mark[]{
 const result:Mark[]=[];
 const index=dataReferences(e.values),rules=visibilityRules(index,settings.objects,settings.temporary?{}:e.visibility?.[settings.name??'']);
 const roots=new Set(rootsForVisibility(rules));
 const put=(pick:Pick,p:Primitive,label?:string,legacyColor?:string,alias?:string)=>{
  if(!visibleAt(rules,alias?{name:alias}:pick))return;
  result.push({pick,occurrences:[pick],provenance:index.occurrences.get(p)??[pick],sourcePrimitive:p,primitive:{...p,color:settings.colors[pick.name+'/'+(pick.member??'')]??(legacyColor?settings.colors[legacyColor]:undefined)??settings.colors[pick.name]??p.color},label});
 };
 const walk=(name:string,v:Value)=>{
  if(isMemberSelection(v)){
   const owners=Object.entries(e.values).filter(([,value])=>value===v.target).map(([n])=>n);
   for(const owner of owners.length?owners:[name]){
   for(const {path,member} of selectionEntries(v)){
    for(const p of member.geometry)put(owners.length?{name:owner,member:pathKey(path)}:{name},p,undefined,owner+'/'+path.join('/'),name);
    for(const entry of memberEntries(member,path))for(const p of entry.member.geometry)put(owners.length?{name:owner,member:pathKey(entry.path)}:{name},p,undefined,owner+'/'+entry.path.join('/'),name);
   }}return;
  }
  for(const [i,p] of (v.geometry??[]).entries())put({name},p,p.type!=='quad'&&p.type!=='triangle'&&i===0?name:undefined);
  for(const {path,member} of memberEntries(v))for(const p of member.geometry)put({name,member:pathKey(path)},p,undefined,name+'/'+path.join('/'));
 };
 // Draw actual named occurrences before alias selections, so picking preserves physical provenance.
 for(const name of Object.keys(e.values)){const v=e.values[name];if(roots.has(name)&&!isMemberSelection(v))walk(name,v)}
 for(const name of Object.keys(e.values)){const v=e.values[name];if(roots.has(name)&&isMemberSelection(v))walk(name,v)}
 return mergeMarks(result,index.order);
}
const svgEl=(tag:string,attrs:Record<string,string|number>={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));return e};
export function drawViewSvg(marks:Mark[],camera:string,onPick?:(p:Pick,occurrences?:Pick[])=>void):SVGElement{
 const svg=svgEl('svg',{viewBox:'0 0 320 200',role:'img','aria-label':'Projected model view'});
 const project=([x,y,z]:V):[number,number,number]=>camera==='front'?[x,-z,-y]:[.94*x+.34*y,-.91*z+.14*x-.4*y,.3*x-.84*y+.45*z];
 const projected=marks.map(m=>({m,p:m.primitive.points.map(project)}));const points=projected.flatMap(m=>m.p);
 if(!points.length)return svg;const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);const minX=Math.min(...xs),minY=Math.min(...ys),width=Math.max(.001,Math.max(...xs)-minX),height=Math.max(.001,Math.max(...ys)-minY),scale=Math.min(290/width,170/height);
 const pos=(p:number[])=>[(p[0]-minX)*scale+(320-width*scale)/2,(p[1]-minY)*scale+(200-height*scale)/2];
 for(const {m,p} of projected.sort((a,b)=>a.p.reduce((s,v)=>s+v[2],0)/a.p.length-b.p.reduce((s,v)=>s+v[2],0)/b.p.length)){
 const color='#'+(m.primitive.color??0x67717d).toString(16).padStart(6,'0');const pts=p.map(x=>pos(x).join(',')).join(' ');let shape:SVGElement;
 if(m.primitive.type==='point'){const [x,y]=pos(p[0]);shape=svgEl('circle',{cx:x,cy:y,r:3,fill:color})}
 else if(m.primitive.type==='quad'||m.primitive.type==='triangle')shape=svgEl('polygon',{points:pts,fill:color,'fill-opacity':m.primitive.opacity??1,stroke:'#5f6873','stroke-width':.7});
 else shape=svgEl('polyline',{points:pts,fill:'none',stroke:color,'stroke-width':1.5});
 if(onPick){shape.style.cursor='pointer';shape.addEventListener('click',()=>onPick(m.pick,markOccurrences(m)))}svg.append(shape);
 }return svg;
}
export type PlacementControls={selected:number|undefined;select:(index:number)=>void;edit:(index:number,item:PageItem)=>void};

export const markOccurrences=(m:Mark)=>m.occurrences??[m.pick];
// Keep first appearance (e.g. target before context), but retain projected addresses.
export function mergeMarks(marks:Mark[],order:Map<string,number>):Mark[]{
 const result=new Map<Primitive,Mark>();
 for(const m of marks){
  const origin=m.sourcePrimitive??m.primitive,previous=result.get(origin);
  if(!previous){result.set(origin,{...m});continue}
  const occurrences=occurrencePicks([...markOccurrences(previous),...markOccurrences(m)],order);
  const provenance=occurrencePicks([...(previous.provenance??markOccurrences(previous)),...(m.provenance??markOccurrences(m))],order);
  result.set(origin,{...previous,pick:previous.focusRole?previous.pick:occurrences[0],occurrences,provenance});
 }
 return [...result.values()];
}

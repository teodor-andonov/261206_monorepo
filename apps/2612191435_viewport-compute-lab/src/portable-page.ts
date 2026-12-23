import type {Evaluation} from './portable-eval.ts';
import {memberEntries,selectionEntries,isMemberSelection,pathKey,memberAt,type Camera,type PageItem,type Primitive,type Value,type V} from '../portable-project/core.ts';
import type {Pick} from './viewport.ts';
import {dataReferences} from './data-references.ts';
import {visibilityRules,visibleAt,rootsForVisibility} from './visibility.ts';
import type {FocusRole} from './focus-model.ts';
export type Mark={pick:Pick;primitive:Primitive;label?:string;sourcePrimitive?:Primitive;focusRole?:'target'|'context'|FocusRole};
export type ViewSettings={objects:string[];camera:string;colors:Record<string,number>;name?:string;temporary?:boolean};
export function viewSettings(v:Value|undefined,name=''):ViewSettings|undefined{
 if(v?.kind!=='view')return;const p=v.properties;return {name,objects:p?.objects as string[]??[],camera:(p?.camera as Camera|undefined)?.properties?.preset??'axon',colors:p?.colors as Record<string,number>??{}};
}
export function viewMarks(e:Evaluation,settings:ViewSettings):Mark[]{
 const result:Mark[]=[],seen=new Set<Primitive>();
 const index=dataReferences(e.values),rules=visibilityRules(index,settings.objects,settings.temporary?{}:e.visibility?.[settings.name??'']);
 const roots=rootsForVisibility(rules);
 const put=(pick:Pick,p:Primitive,label?:string,legacyColor?:string,alias?:string)=>{
  if(!visibleAt(rules,alias?{name:alias}:pick)||seen.has(p))return;seen.add(p);
  result.push({pick,sourcePrimitive:p,primitive:{...p,color:settings.colors[pick.name+'/'+(pick.member??'')]??(legacyColor?settings.colors[legacyColor]:undefined)??settings.colors[pick.name]??p.color},label});
 };
 const walk=(name:string,v:Value)=>{
  if(isMemberSelection(v)){
   const owner=Object.entries(e.values).find(([,value])=>value===v.target)?.[0]??name;
   for(const {path,member} of selectionEntries(v)){
    for(const p of member.geometry)put({name:owner,member:pathKey(path)},p,undefined,owner+'/'+path.join('/'),name);
    for(const entry of memberEntries(member,path))for(const p of entry.member.geometry)put({name:owner,member:pathKey(entry.path)},p,undefined,owner+'/'+entry.path.join('/'),name);
   }return;
  }
  for(const [i,p] of (v.geometry??[]).entries())put({name},p,p.type!=='quad'&&i===0?name:undefined);
  for(const {path,member} of memberEntries(v))for(const p of member.geometry)put({name,member:pathKey(path)},p,undefined,name+'/'+path.join('/'));
 };
 // Draw actual named occurrences before alias selections, so picking preserves physical provenance.
 for(const name of roots){const v=e.values[name];if(v&&!isMemberSelection(v))walk(name,v)}
 for(const name of roots){const v=e.values[name];if(v&&isMemberSelection(v))walk(name,v)}
 return result;
}
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='')=>{const x=document.createElement(tag);x.className=cls;x.textContent=text;return x};
const svgEl=(tag:string,attrs:Record<string,string|number>={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));return e};
export function drawViewSvg(marks:Mark[],camera:string,onPick?:(p:Pick)=>void):SVGElement{
 const svg=svgEl('svg',{viewBox:'0 0 320 200',role:'img','aria-label':'Projected model view'});
 const project=([x,y,z]:V):[number,number,number]=>camera==='front'?[x,-z,-y]:[.94*x+.34*y,-.91*z+.14*x-.4*y,.3*x-.84*y+.45*z];
 const projected=marks.map(m=>({m,p:m.primitive.points.map(project)}));const points=projected.flatMap(m=>m.p);
 if(!points.length)return svg;const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);const minX=Math.min(...xs),minY=Math.min(...ys),width=Math.max(.001,Math.max(...xs)-minX),height=Math.max(.001,Math.max(...ys)-minY),scale=Math.min(290/width,170/height);
 const pos=(p:number[])=>[(p[0]-minX)*scale+(320-width*scale)/2,(p[1]-minY)*scale+(200-height*scale)/2];
 for(const {m,p} of projected.sort((a,b)=>a.p.reduce((s,v)=>s+v[2],0)/a.p.length-b.p.reduce((s,v)=>s+v[2],0)/b.p.length)){
 const color='#'+(m.primitive.color??0x67717d).toString(16).padStart(6,'0');const pts=p.map(x=>pos(x).join(',')).join(' ');let shape:SVGElement;
 if(m.primitive.type==='point'){const [x,y]=pos(p[0]);shape=svgEl('circle',{cx:x,cy:y,r:3,fill:color})}
 else if(m.primitive.type==='quad')shape=svgEl('polygon',{points:pts,fill:color,'fill-opacity':m.primitive.opacity??1,stroke:'#5f6873','stroke-width':.7});
 else shape=svgEl('polyline',{points:pts,fill:'none',stroke:color,'stroke-width':1.5});
 if(onPick){shape.style.cursor='pointer';shape.addEventListener('click',()=>onPick(m.pick))}svg.append(shape);
 }return svg;
}
export type PlacementControls={selected:number|undefined;select:(index:number)=>void;edit:(index:number,item:PageItem)=>void};
export function renderPage(host:HTMLElement,model:Evaluation,name:string,onOpen:(name:string)=>void,onPick:(pick:Pick)=>void,controls?:PlacementControls){
 host.replaceChildren();const value=model.values[name];if(value?.kind!=='page')return;
 const p=value.properties??{},title=el('h2',String(p.title??name));host.append(title);
 const sheet=el('div','','portable-sheet');host.append(sheet);
 for(const [i,item] of ((p.items??[]) as PageItem[]).entries()){
 const card=el('article','','portable-sheet-item');Object.assign(card.style,{left:(100*item.x)+'%',top:(100*item.y)+'%',width:(100*item.w)+'%',height:(100*item.h)+'%'});card.setAttribute('aria-label','Placement '+(i+1));
 if(controls){
  const control=controls;
  card.classList.toggle('placement-selected',controls.selected===i);
  const move=el('button','↕','placement-move');move.title='Move placement '+(i+1);move.setAttribute('aria-label','Move placement '+(i+1));
  const resize=el('button','↘','placement-resize');resize.title='Resize placement '+(i+1);resize.setAttribute('aria-label','Resize placement '+(i+1));
  function gesture(handle:HTMLButtonElement,mode:'move'|'resize'){
   handle.onpointerdown=e=>{e.preventDefault();e.stopPropagation();const bounds=sheet.getBoundingClientRect(),start={x:e.clientX,y:e.clientY};let next={...item},moved=false;
    handle.setPointerCapture(e.pointerId);card.classList.add('placement-selected');
    handle.onpointermove=m=>{if(!handle.hasPointerCapture(m.pointerId))return;
     const dx=(m.clientX-start.x)/bounds.width,dy=(m.clientY-start.y)/bounds.height;
     moved=moved||Math.hypot(m.clientX-start.x,m.clientY-start.y)>3;
     const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x));
     const round=(x:number)=>Number(x.toFixed(4));
     if(mode==='move'){next.x=round(clamp(item.x+dx,0,1-item.w));next.y=round(clamp(item.y+dy,0,1-item.h))}
     else{next.w=round(clamp(item.w+dx,.025,1-item.x));next.h=round(clamp(item.h+dy,.025,1-item.y))}
     Object.assign(card.style,{left:next.x*100+'%',top:next.y*100+'%',width:next.w*100+'%',height:next.h*100+'%'});
    };
    handle.onpointerup=m=>{if(handle.hasPointerCapture(m.pointerId))handle.releasePointerCapture(m.pointerId);handle.onpointermove=null;if(moved)control.edit(i,next);else control.select(i)};
    handle.onpointercancel=()=>{handle.onpointermove=null;control.select(i)};
   }
  }
  gesture(move,'move');gesture(resize,'resize');card.append(move,resize);card.addEventListener('click',e=>{if(!(e.target as HTMLElement).closest('button,svg'))control.select(i)});
 }
 if(item.type==='text'){card.append(el('p',item.text??''));sheet.append(card);continue}
 const ref=item.ref??'',v=model.values[ref],head=el('div','','sheet-head');head.append(el('strong',ref));const b=el('button',item.type==='view'?'Open view':'Inspect table');b.onclick=()=>onOpen(ref);head.append(b);card.append(head);
 if(item.type==='view'&&v?.kind==='view'){const settings=viewSettings(v,ref)!;card.append(drawViewSvg(viewMarks(model,settings),settings.camera,onPick));const refs=dataReferences(model.values);const missing=settings.objects.filter(n=>!refs.resolve(n));if(missing.length)card.append(el('p','Unresolved: '+missing.join(', '),'error'))}
 else if(item.type==='table'&&v?.kind==='table'){const rows=(v.properties?.rows??[]) as Record<string,unknown>[];const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];const table=el('table'),thead=el('thead'),tr=el('tr');keys.forEach(k=>tr.append(el('th',k)));thead.append(tr);table.append(thead);const tbody=el('tbody');rows.forEach(r=>{const row=el('tr');keys.forEach(k=>row.append(el('td',typeof r[k]==='number'?String(Number((r[k] as number).toFixed(4))):String(r[k]??''))));tbody.append(row)});table.append(tbody);card.append(table)}
 else card.append(el('p','Unresolved placement: '+ref,'error'));
 sheet.append(card)
 }
}


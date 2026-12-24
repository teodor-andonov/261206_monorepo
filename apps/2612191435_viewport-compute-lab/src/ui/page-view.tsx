import {sizeFor,viewInside} from '../../portable-project/drawing.ts';
import {useLayoutEffect,useRef,type PointerEvent} from 'react';
import type {Evaluation} from '../portable-eval';
import type {PageItem,Value} from '../../portable-project/core';
import type {Pick} from '../viewport';
import {drawMarksSvg,drawViewSvg,viewMarks,viewSettings,type PlacementControls} from '../portable-page';
import {dataReferences} from '../data-references';
import {Card,CardContent} from './shadcn/card';
import {Button} from './shadcn/button';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from './shadcn/table';
import {renderRegion} from './mount';


export function AddressedTable({model,value,onPick}:{model:Evaluation;value:Value;onPick:(p:Pick)=>void}){
 const rows=(value.properties?.rows??[]) as Record<string,unknown>[],keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];
 const addresses=value.properties?.rowAddresses as string[]|undefined,index=addresses?dataReferences(model.values):undefined;
 return <Table><TableHeader><TableRow>{keys.map(k=><TableHead key={k}>{k}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map((r,i)=>{
  const address=addresses?.[i],ref=address?index?.resolve(address):undefined;
  return <TableRow key={i} className={ref?'cursor-pointer':undefined} tabIndex={ref?0:undefined} aria-label={ref?'Inspect '+ref.expression:undefined} title={address} onClick={ref?e=>{e.stopPropagation();onPick(ref.pick)}:undefined} onKeyDown={ref?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();onPick(ref.pick)}}:undefined}>
   {keys.map((k,j)=><TableCell key={k}>{typeof r[k]==='number'?String(Number((r[k] as number).toFixed(4))):String(r[k]??'')}{j===0&&address&&!ref&&<span className="block text-destructive">Unresolved address</span>}</TableCell>)}
  </TableRow>
 })}</TableBody></Table>
}

function Projection({model,refName,onPick}:{model:Evaluation;refName:string;onPick:(p:Pick,occurrences?:Pick[])=>void}){
 const host=useRef<HTMLDivElement>(null),settings=viewSettings(model.values[refName],refName)!,size=sizeFor(model.values[refName],'view');
 useLayoutEffect(()=>{try{host.current?.replaceChildren(drawMarksSvg(viewInside(model,refName,{x:0,y:0,w:size.widthMm,h:size.heightMm},[],false),onPick,size.widthMm,size.heightMm))}catch{host.current?.replaceChildren(drawViewSvg(viewMarks(model,settings),settings.camera,onPick,size.widthMm,size.heightMm))}},[model,refName,onPick]);
 return <div ref={host} className="flex min-h-0 flex-1"/>;
}
function PagePlacement({model,item,index,onOpen,onPick,controls}:{model:Evaluation;item:PageItem;index:number;onOpen:(name:string)=>void;onPick:(p:Pick,occurrences?:Pick[])=>void;controls?:PlacementControls}){
 const card=useRef<HTMLDivElement>(null),drag=useRef<{pointer:number;mode:'move'|'resize';start:{x:number;y:number};bounds:DOMRect;next:PageItem;moved:boolean}|undefined>(undefined);
 function pointerDown(event:PointerEvent<HTMLButtonElement>,mode:'move'|'resize'){
  event.preventDefault();event.stopPropagation();if(!card.current||!controls)return;
  const sheet=card.current.parentElement!;event.currentTarget.setPointerCapture(event.pointerId);
  card.current.classList.add('placement-selected');drag.current={pointer:event.pointerId,mode,start:{x:event.clientX,y:event.clientY},bounds:sheet.getBoundingClientRect(),next:{...item},moved:false};
 }
 function pointerMove(event:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointer!==event.pointerId||!card.current)return;
  const dx=(event.clientX-d.start.x)/d.bounds.width,dy=(event.clientY-d.start.y)/d.bounds.height;
  d.moved||=Math.hypot(event.clientX-d.start.x,event.clientY-d.start.y)>3;
  const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x)),round=(x:number)=>Number(x.toFixed(4));
  if(d.mode==='move'){d.next.x=round(clamp(item.x+dx,0,1-item.w));d.next.y=round(clamp(item.y+dy,0,1-item.h))}
  else{d.next.w=round(clamp(item.w+dx,.025,1-item.x));d.next.h=round(clamp(item.h+dy,.025,1-item.y))}
  Object.assign(card.current.style,{left:d.next.x*100+'%',top:d.next.y*100+'%',width:d.next.w*100+'%',height:d.next.h*100+'%'});
 }
 function pointerUp(event:PointerEvent<HTMLButtonElement>){
  const d=drag.current;if(!d||d.pointer!==event.pointerId)return;drag.current=undefined;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);if(d.moved)controls?.edit(index,d.next);else controls?.select(index)
 }
 const refName=item.ref??'',v=model.values[refName],settings=item.type==='view'&&v?.kind==='view'?viewSettings(v,refName):undefined,refs=settings?dataReferences(model.values):undefined,missing=settings?.objects.filter(n=>!refs?.resolve(n))??[];
 return <Card size="sm" ref={card} className={'portable-sheet-item gap-2 p-2'+(controls?.selected===index?' placement-selected':'')} style={{left:item.x*100+'%',top:item.y*100+'%',width:item.w*100+'%',height:item.h*100+'%'}} aria-label={'Placement '+(index+1)} onClick={e=>{if(!(e.target as HTMLElement).closest('button,svg'))controls?.select(index)}}>
  {controls&&<><Button variant="outline" size="icon-xs" className="placement-move" title={'Move placement '+(index+1)} aria-label={'Move placement '+(index+1)} onPointerDown={e=>pointerDown(e,'move')} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{drag.current=undefined;controls.select(index)}}>↕</Button><Button variant="outline" size="icon-xs" className="placement-resize" title={'Resize placement '+(index+1)} aria-label={'Resize placement '+(index+1)} onPointerDown={e=>pointerDown(e,'resize')} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{drag.current=undefined;controls.select(index)}}>↘</Button></>}
  {item.type==='text'?<p className="text-sm">{item.text??''}</p>:<><div className="flex items-center justify-between gap-2"><strong className="min-w-0 truncate text-xs">{refName}</strong><Button variant="ghost" size="xs" onClick={()=>onOpen(refName)}>{item.type==='view'?'Open view':'Inspect table'}</Button></div>
  {settings?<><Projection model={model} refName={refName} onPick={onPick}/>{missing.length>0&&<p className="text-xs text-destructive">Unresolved: {missing.join(', ')}</p>}</>:item.type==='table'&&v?.kind==='table'?<AddressedTable model={model} value={v} onPick={onPick}/>:<p className="text-sm text-destructive">Unresolved placement: {refName}</p>}</>}
 </Card>
}
export function renderPage(host:HTMLElement,model:Evaluation,name:string,onOpen:(name:string)=>void,onPick:(pick:Pick,occurrences?:Pick[])=>void,controls?:PlacementControls){
 const value=model.values[name];if(value?.kind!=='page'){renderRegion(host,null);return}const p=value.properties??{},size=sizeFor(value,'page');
 renderRegion(host,<div className="space-y-3"><h2 className="text-lg font-medium">{String(p.title??name)}</h2><div className="portable-sheet rounded-lg border bg-background" style={{aspectRatio:size.widthMm+'/'+size.heightMm}}>{((p.items??[]) as PageItem[]).map((item,i)=><PagePlacement key={i} model={model} item={item} index={i} onOpen={onOpen} onPick={onPick} controls={controls}/>)}</div></div>);
}

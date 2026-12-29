import type {Evaluation} from './publication-model.ts';
import type {Pick} from './occurrence.ts';
import {viewSettings,viewMarks,markOccurrences,type Mark} from './portable-page.ts';
import {dataReferences} from './data-references.ts';
import {tableData} from './publish-data.ts';
import {type V,type PageItem,type SheetSize,viewSize,pageSize} from './core.ts';
export type Box={x:number;y:number;w:number;h:number};
type Appearance={fill?:string;stroke?:string;strokeWidth?:number;opacity?:number;pick?:Pick;occurrences?:Pick[]};
export type DrawMark=Appearance&({type:'polyline'|'polygon';points:[number,number][]}|{type:'circle';cx:number;cy:number;r:number}|{type:'rect';x:number;y:number;w:number;h:number}|{type:'text';x:number;y:number;size:number;text:string});
export type Drawing={name:string;widthMm:number;heightMm:number;marks:DrawMark[];diagnostics:string[]};
const round=(n:number)=>Number(n.toFixed(5));
const rgb=(color:number)=>'#'+color.toString(16).padStart(6,'0');
const text=(x:number,y:number,size:number,value:string):DrawMark=>({type:'text',x,y,size,text:value,fill:'#20252a'});
const rect=(x:number,y:number,w:number,h:number,fill:string,stroke?:string):DrawMark=>({type:'rect',x,y,w,h,fill,stroke,strokeWidth:.18});
const pad=(b:Box,n:number):Box=>({x:b.x+n,y:b.y+n,w:b.w-2*n,h:b.h-2*n});
function checkBox(b:Box){if(![b.x,b.y,b.w,b.h].every(Number.isFinite)||b.w<=0||b.h<=0)throw Error('Invalid drawing placement bounds')}
export function sizeFor(value:{properties?:Record<string,unknown>},kind:'view'|'page'):SheetSize{
 const s=(value.properties?.size??(kind==='view'?viewSize:pageSize)) as SheetSize;
 if(![s.widthMm,s.heightMm].every(n=>Number.isFinite(n)&&n>=20&&n<=2000))throw Error('Invalid physical paper size');
 return s;
}
export function projectDrawing(marks:Mark[],camera:string,box:Box):DrawMark[]{
 checkBox(box);if(!['front','axon'].includes(camera))throw Error('Unsupported saved camera: '+camera);
 const project=([x,y,z]:V):[number,number,number]=>camera==='front'?[x,-z,-y]:[.94*x+.34*y,-.91*z+.14*x-.4*y,.3*x-.84*y+.45*z];
 const projected=marks.map(m=>({m,p:m.primitive.points.map(project)})).filter(x=>x.p.length);
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const item of projected)for(const [x,y,z] of item.p){if(![x,y,z].every(Number.isFinite))throw Error('Invalid projected point');minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}
 if(!projected.length)return [];
 const width=Math.max(.001,maxX-minX),height=Math.max(.001,maxY-minY),margin=Math.min(4,box.w*.06,box.h*.06),scale=Math.min((box.w-2*margin)/width,(box.h-2*margin)/height);
 const pos=(p:number[]):[number,number]=>[round(box.x+(p[0]-minX)*scale+(box.w-width*scale)/2),round(box.y+(p[1]-minY)*scale+(box.h-height*scale)/2)];
 const depth=(p:number[][])=>p.reduce((s,v)=>s+v[2],0)/p.length;
 return projected.sort((a,b)=>depth(a.p)-depth(b.p)).map(({m,p})=>{
  const color=rgb(m.primitive.color??0x67717d),points=p.map(pos),pick=m.pick,occurrences=markOccurrences(m);
  if(m.primitive.type==='point')return {type:'circle',cx:points[0][0],cy:points[0][1],r:.8,fill:color,pick,occurrences};
  if(m.primitive.type==='quad'||m.primitive.type==='triangle')return {type:'polygon',points,fill:color,opacity:m.primitive.opacity??1,stroke:m.primitive.showEdges===false?undefined:'#5f6873',strokeWidth:m.primitive.showEdges===false?0:.15,pick,occurrences};
  return {type:'polyline',points,fill:'none',stroke:color,strokeWidth:.35,pick,occurrences};
 });
}
const textWidth=(s:string,size:number)=>Array.from(s).reduce((w,c)=>w+(/[MW@%]/.test(c)?.95:/[ilI.,'|:;]/.test(c)?.35:.68),0)*size;
function ensureLabel(s:string,b:Box,size:number){if(textWidth(s,size)>b.w||size*1.4>b.h)throw Error('Text placement overflow: '+s.slice(0,60))}
export function viewInside(model:Evaluation,ref:string,box:Box,diagnostics:string[],title=true):DrawMark[]{
 const value=model.values[ref],settings=viewSettings(value,ref);if(!settings)throw Error('Missing saved view: '+ref);
 const index=dataReferences(model.values),rules=model.visibility?.[ref],missing=[...settings.objects,...(rules?.show??[]),...(rules?.hide??[])].filter(n=>!index.resolve(n));if(missing.length)throw Error('Unresolved view references in '+ref+': '+missing.join(', '));
 const result:DrawMark[]=[],inside=pad(box,2);checkBox(inside);
 if(title){ensureLabel(ref,inside,3);result.push(text(inside.x,inside.y+3,3,ref));inside.y+=5;inside.h-=5}
 const legend=(value.properties?.legend??[]) as {label:string;color:number}[];
 if(legend.length){
  const size=2.5,total=legend.reduce((n,l)=>n+5+textWidth(l.label,size)+3,0);if(total>inside.w)throw Error('Legend overflow: '+ref);
  let x=inside.x,y=inside.y+inside.h-3.5;
  for(const l of legend){if(typeof l.label!=='string'||!Number.isInteger(l.color)||l.color<0||l.color>0xffffff)throw Error('Invalid legend: '+ref);result.push(rect(x,y,3,3,rgb(l.color)),text(x+4.3,y+2.5,size,l.label));x+=5+textWidth(l.label,size)+3}
  inside.h-=6;
 }
 checkBox(inside);const marks=viewMarks(model,settings);
 if(!marks.length)diagnostics.push(ref+': saved view has no drawable geometry');
 result.push(...projectDrawing(marks,settings.camera,inside));return result;
}
function printable(v:unknown){if(v===null||v===undefined)return '';if(typeof v==='number')return String(Number(v.toFixed(3)));return typeof v==='object'?JSON.stringify(v):String(v)}
function tableInside(model:Evaluation,ref:string,box:Box,diagnostics:string[]):DrawMark[]{
 const t=tableData(model,ref),inside=pad(box,2);checkBox(inside);
 if(t.rowAddresses?.some(r=>!r.address))throw Error('Unresolved schedule row address: '+ref);
 const result:DrawMark[]=[text(inside.x,inside.y+3,3,ref)];
 ensureLabel(ref,inside,3);inside.y+=5;inside.h-=5;if(!t.columns.length){diagnostics.push(ref+': schedule is empty');return result}
 const rows=[t.columns,...t.rows.map(r=>t.columns.map(k=>printable(r[k])))];
 // Physical table font, conservative width estimates and explicit overflow rejection. No clipped rows.
 let size=2.6,widths:number[]=[],rowHeight=0;
 for(;;){rowHeight=size*1.45;widths=t.columns.map((_,i)=>rows.reduce((w,r)=>Math.max(w,textWidth(r[i],size)),0)+2.2);
  if(widths.reduce((s,n)=>s+n,0)<=inside.w&&rowHeight*rows.length<=inside.h)break;
  size=round(size-.1);if(size<2.4)throw Error('Schedule overflow: '+ref+'; enlarge placement or sheet ('+t.rows.length+' rows, '+t.columns.length+' columns)')
 }
 const slack=(inside.w-widths.reduce((a,b)=>a+b,0))/widths.length;widths=widths.map(w=>w+slack);
 const index=dataReferences(model.values);
 for(const [i,row] of rows.entries()){
  let x=inside.x;const y=inside.y+i*rowHeight;
  const refAddress=i?t.rowAddresses?.[i-1]?.expression:undefined,pick=refAddress?index.resolve(refAddress)?.pick:undefined;
  for(const [j,cell] of row.entries()){if(/\r|\n/.test(cell))throw Error('Multiline schedule cell not supported: '+ref);
   result.push({...rect(x,y,widths[j],rowHeight,i===0?'#e7eaec':i%2?'#ffffff':'#f6f7f8','#c2c7ca'),pick},{...text(x+1,y+size+0.25,size,cell),pick});x+=widths[j]
  }
 }
 diagnostics.push(ref+': text values preserve labels; numeric display rounded to 3 decimals (CSV preserves full values)');return result;
}
export function makeDrawing(model:Evaluation,name:string):Drawing{
 const value=model.values[name];if(!value||!['view','page'].includes(value.kind))throw Error('Missing view or page: '+name);
 const {widthMm,heightMm}=sizeFor(value,value.kind as 'view'|'page'),marks:DrawMark[]=[rect(0,0,widthMm,heightMm,'#ffffff')],diagnostics=['Sampled model primitives, painter depth sorting, no exact hidden-line removal.'];
 if(value.kind==='view')marks.push(...viewInside(model,name,{x:0,y:0,w:widthMm,h:heightMm},diagnostics));
 else{
  const title=String(value.properties?.title??name);ensureLabel(title,{x:5,y:0,w:widthMm-10,h:10},4);marks.push(text(5,7,4,title));
  const items=value.properties?.items as PageItem[];if(!Array.isArray(items))throw Error('Invalid page placements');
  for(const item of items){if(![item.x,item.y,item.w,item.h].every(Number.isFinite)||item.x<0||item.y<0||item.w<=0||item.h<=0||item.x+item.w>1.00001||item.y+item.h>1.00001)throw Error('Invalid normalized page placement');
   const box={x:item.x*widthMm,y:10+item.y*(heightMm-10),w:item.w*widthMm,h:item.h*(heightMm-10)};marks.push(rect(box.x,box.y,box.w,box.h,'#ffffff','#c2c7ca'));
   if(item.type==='view')marks.push(...viewInside(model,item.ref??'',box,diagnostics));
   else if(item.type==='table')marks.push(...tableInside(model,item.ref??'',box,diagnostics));
   else if(item.type==='text'){const inside=pad(box,2),lines=String(item.text??'').split(/\r?\n/),size=3;if(lines.length*size*1.4>inside.h)throw Error('Text placement overflow');for(const [i,line] of lines.entries()){ensureLabel(line,inside,size);marks.push(text(inside.x,inside.y+size+i*size*1.4,size,line))}}
   else throw Error('Unsupported page placement');
  }
 }
 return {name,widthMm,heightMm,marks,diagnostics};
}
export function drawElementAttributes(mark:DrawMark):Record<string,string|number>{
 const a:Record<string,string|number>={};if(mark.fill!==undefined)a.fill=mark.fill;if(mark.stroke!==undefined)a.stroke=mark.stroke;if(mark.strokeWidth!==undefined)a['stroke-width']=round(mark.strokeWidth);if(mark.opacity!==undefined)a['fill-opacity']=mark.opacity;
 switch(mark.type){case 'polygon':case 'polyline':a.points=mark.points.map(p=>p.map(round).join(',')).join(' ');break;case 'circle':Object.assign(a,{cx:round(mark.cx),cy:round(mark.cy),r:round(mark.r)});break;case 'rect':Object.assign(a,{x:round(mark.x),y:round(mark.y),width:round(mark.w),height:round(mark.h)});break;case 'text':Object.assign(a,{x:round(mark.x),y:round(mark.y),'font-family':'Noto Sans','font-size':round(mark.size)});break}
 return a;
}
const escape=(s:unknown)=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
function base64(bytes:Uint8Array){let value='';for(let i=0;i<bytes.length;i+=8192)value+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(value)}
export function drawingSvg(drawing:Drawing,font?:Uint8Array,pixels?:{width:number;height:number}){
 const {widthMm,heightMm}=drawing,width=pixels?pixels.width:widthMm+'mm',height=pixels?pixels.height:heightMm+'mm';
 const style=font?'<style>@font-face{font-family:"Noto Sans";src:url(data:font/ttf;base64,'+base64(font)+') format("truetype");font-weight:400;}</style>':'';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+widthMm+' '+heightMm+'"><title>'+escape(drawing.name)+'</title><desc>'+escape(drawing.diagnostics.join(' '))+'</desc>'+style+drawing.marks.map(m=>'<'+m.type+Object.entries(drawElementAttributes(m)).map(([k,v])=>' '+k+'="'+escape(v)+'"').join('')+(m.type==='text'?'>'+escape(m.text)+'</text>':'/>')).join('')+'</svg>\n';
}
export function pixelSize(d:Drawing,dpi:number){
 if(!Number.isFinite(dpi)||dpi<36||dpi>600)throw Error('Choose PNG resolution 36–600 dpi');
 const width=Math.round(d.widthMm*dpi/25.4),height=Math.round(d.heightMm*dpi/25.4);if(width>8192||height>8192||width*height>32e6)throw Error('PNG resolution exceeds 8192px or 32M pixels');return {width,height};
}

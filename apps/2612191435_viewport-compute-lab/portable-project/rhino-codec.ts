import {length,sub,evaluateCurve,type Primitive,type V,type CurveDefinition} from './core.ts';
import {readRhinoStudy,type NativeStudy} from './native-study.ts';
import type {RhinoAsset,RhinoMember,RhinoConversion} from './rhino-reference.ts';
// All Rhino native objects remain within this optional exchange adapter.
type Native=any;
const dispose=(value:Native)=>value?.delete?.();
const units:Record<string,number>={Angstroms:1e-10,Nanometers:1e-9,Microns:1e-6,Millimeters:.001,Centimeters:.01,Decimeters:.1,Meters:1,Dekameters:10,Hectometers:100,Kilometers:1000,Megameters:1e6,Gigameters:1e9,Microinches:2.54e-8,Mils:.0000254,Inches:.0254,Feet:.3048,Yards:.9144,Miles:1609.344,PrinterPoints:.0254/72,PrinterPicas:.0254/6,NauticalMiles:1852};
const enumValue=(x:Native)=>typeof x==='number'?x:x?.value;
function exactCurve(g:Native,factor:number,p:(v:number[])=>V):CurveDefinition|undefined{
 const arc=g.tryGetArc();if(arc){try{const plane=arc.plane,def:CurveDefinition={type:'arc',origin:p(plane.origin),x:plane.xAxis,y:plane.yAxis,radius:arc.radius*factor,start:0,sweep:arc.angle};const [a,b]=g.domain;
 if(length(sub(evaluateCurve(def,0),p(g.pointAt(a))))<1e-7&&length(sub(evaluateCurve(def,1),p(g.pointAt(b))))<1e-7)return def;
 }finally{dispose(arc)}}
 const circle=g.tryGetCircle();if(circle){try{const plane=circle.plane,def:CurveDefinition={type:'arc',origin:p(plane.origin),x:plane.xAxis,y:plane.yAxis,radius:circle.radius*factor,start:0,sweep:2*Math.PI};const [a]=g.domain;if(length(sub(evaluateCurve(def,0),p(g.pointAt(a))))<1e-7)return def}finally{dispose(circle)}}
 if(g.constructor.name==='NurbsCurve'&&!g.isRational&&[2,3].includes(g.degree)&&g.spanCount===1){
  const points=g.points(),knots=g.knots();try{
  const raw=Array.from({length:points.count},(_,i)=>points.get(i) as number[]),k=Array.from({length:knots.count},(_,i)=>knots.get(i) as number);
  if(raw.length===g.degree+1&&raw.every(c=>Math.abs(c[3]-1)<1e-9)&&k.length===2*g.degree&&k.slice(0,g.degree).every(x=>x===k[0])&&k.slice(g.degree).every(x=>x===k.at(-1)))return {type:'bezier',controls:raw.map(p)};
  }finally{dispose(points);dispose(knots)}
 }
}
export function decode3dm(r:Native,path:string,bytes:Uint8Array):RhinoAsset{
 const doc=r.File3dm.fromByteArray(bytes);if(!doc)throw Error('Invalid Rhino 3DM: '+path);
 try{
 const settings=doc.settings(),unit=settings.modelUnitSystem;dispose(settings);
 const name=Object.keys(units).find(k=>enumValue(r.UnitSystem[k])===enumValue(unit));if(!name)throw Error('Unsupported/unspecified Rhino model units: '+path);
 const factor=units[name],p=(v:number[]):V=>{const xyz=v.slice(0,3).map(n=>n*factor);if(xyz.length!==3||!xyz.every(Number.isFinite))throw Error('Invalid Rhino XYZ');return xyz as V};
 const mesh=(g:Native):Primitive[]=>{const vs=g.vertices(),fs=g.faces();try{const pts=Array.from({length:vs.count},(_,i)=>p(vs.get(i)));return Array.from({length:fs.count},(_,i)=>{const [a,b,c,d]=fs.get(i);const points=(c===d?[a,b,c]:[a,b,c,d]).map(j=>pts[j]);if(points.some(v=>!v))throw Error('Invalid mesh face');return {type:points.length===3?'triangle':'quad',points} as Primitive})}finally{dispose(vs);dispose(fs)}};
 const curve=(g:Native):Primitive=>{const [a,b]=g.domain;const points=Array.from({length:129},(_,i)=>p(g.pointAt(a+(b-a)*i/128)));return {type:'line',points}};
 const objects:Record<string,RhinoMember>={};const table=doc.objects(),layers=doc.layers(),groups=doc.groups(),materials=doc.materials();
 try{for(let i=0;i<table.count;i++){const obj=table.get(i),g=obj.geometry(),a=obj.attributes();try{
 const layer=layers.findIndex(a.layerIndex),material=a.materialIndex>=0?materials.findIndex(a.materialIndex):null;
 const properties:Record<string,unknown>={asset:path,guid:a.id,name:a.name||a.id,nativeType:g.constructor.name,units:name,factorToMetres:factor,layer:layer?.fullPath??layer?.name??'',layerIndex:a.layerIndex,layerColor:layer?.color,material:material?.name??'',materialIndex:a.materialIndex,materialColor:material?.diffuseColor,objectColor:a.objectColor,groups:(a.getGroupList()??[]).map((index:number)=>{const group=groups.findIndex(index);try{return {index,name:group?.name??''}}finally{dispose(group)}}),userText:Object.fromEntries(a.getUserStrings()??[])};
 dispose(layer);dispose(material);
 let conversion:RhinoConversion|undefined;let geometry:Primitive[]=[],status='Preview unavailable; original retained';
 try{
 if(g instanceof r.Point){geometry=[{type:'point',points:[p(g.location)]}];status='Native point preview';conversion={kind:'point',point:p(g.location)}}
 else if(g instanceof r.Mesh){geometry=mesh(g);status='Native mesh preview';conversion={kind:'mesh',faces:geometry}}
 else if(g instanceof r.Curve){const poly=g.tryGetPolyline();if(poly){try{geometry=[{type:'line',points:Array.from({length:poly.count},(_,j)=>p(poly.get(j)))}];status='Polyline preview';const points=geometry[0].points,closed=length(sub(points[0],points.at(-1)!))<1e-8;conversion={kind:'curve',definition:points.length===2?{type:'line',start:points[0],end:points[1]}:{type:'polyline',vertices:closed?points.slice(0,-1):points,closed}}}finally{dispose(poly)}}else{geometry=[curve(g)];status='Sampled curve preview (128 intervals)';const definition=exactCurve(g,factor,p);if(definition)conversion={kind:'curve',definition}}}
 else if(g instanceof r.Brep){const faces=g.faces(),edges=g.edges();try{for(let j=0;j<faces.count;j++){const face=faces.get(j),m=face.getMesh(r.MeshType.Render);try{if(m)geometry.push(...mesh(m))}finally{dispose(m);dispose(face)}}if(geometry.length)status='Existing render mesh proxy (not native B-rep)';else{for(let j=0;j<edges.count;j++){const edge=edges.get(j);try{geometry.push(curve(edge))}finally{dispose(edge)}}status='Sampled B-rep edges; no render mesh'}}finally{dispose(faces);dispose(edges)}}
 else if(g instanceof r.Surface){const u=g.domain(0),v=g.domain(1),grid=Array.from({length:17},(_,j)=>Array.from({length:17},(_,k)=>p(g.pointAt(u[0]+(u[1]-u[0])*k/16,v[0]+(v[1]-v[0])*j/16))));for(let j=0;j<16;j++)for(let k=0;k<16;k++)geometry.push({type:'quad',points:[grid[j][k],grid[j][k+1],grid[j+1][k+1],grid[j+1][k]]});status='Sampled untrimmed surface proxy (16×16)'}
 }catch(e){geometry=[];status='Preview unavailable: '+String(e)}
 let nativeStudy:NativeStudy|undefined;
 try{nativeStudy=readRhinoStudy(r,g,factor)}catch(e){properties.nativeStudyStatus=String(e)}
 if(nativeStudy)properties.nativeStudyStatus='Exact clamped NURBS; opt-in SMLib study';
 else if(g instanceof r.Brep)properties.nativeStudyStatus='B-rep trims not exposed by pinned 8.35.0 codec; retain original';
 objects[a.id]={nativeStudy,id:a.id,kind:'rhino-reference',geometry,properties:{...properties,status,conversionAvailable:conversion?'exact':'reference only'},conversion,source:path+'#'+a.id};
 }finally{dispose(a);dispose(g);dispose(obj)}}}finally{/* Tables are owned by the File3dm document. */}
 return {path,objects,units:name,factorToMetres:factor};
 }finally{dispose(doc)}
}

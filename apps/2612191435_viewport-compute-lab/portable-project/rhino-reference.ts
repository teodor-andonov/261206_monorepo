import {point,definedCurve,cross,sub,length,dot,type CurveDefinition,type V,type Primitive,type Command,type Value,type Member} from './core.ts';
import type {NativeStudy} from './native-study.ts';
export type RhinoAsset={path:string;objects:Record<string,RhinoMember>;units:string;factorToMetres:number};
let assets:Record<string,RhinoAsset>={};
export function setRhinoAssets(next:Record<string,RhinoAsset>){assets=next}
export function reference3dm(path:string,guids:string[]):Value{
 const asset=assets[path];if(!asset)throw Error('Missing or unreadable Rhino asset: '+path);
 if(!Array.isArray(guids)||new Set(guids).size!==guids.length)throw Error('Reference requires unique Rhino GUIDs');
 const members=guids.map(guid=>asset.objects[guid]??{id:guid,kind:'rhino-missing',geometry:[],properties:{asset:path,guid,status:'Missing GUID after refresh'}});
 return {kind:'collection',members,properties:{asset:path,units:asset.units,factorToMetres:asset.factorToMetres,missing:members.filter(x=>x.kind==='rhino-missing').map(x=>x.id)}};
}

export type RhinoConversion={kind:'point';point:V}|{kind:'curve';definition:CurveDefinition}|{kind:'mesh';faces:Primitive[]};
export type RhinoMember=Member&{conversion?:RhinoConversion;nativeStudy?:NativeStudy};
const finite=(p:V)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
function provenance(metadata:Record<string,unknown>={}){return {name:metadata.name,layer:metadata.layer,rhino:{...metadata}}}
export function importedPoint(x:number,y:number,z:number,metadata:Record<string,unknown>={}){
 const p=point(x,y,z);return {...p,properties:{...provenance(metadata),...p.properties}}
}
export function importedCurve(definition:CurveDefinition,metadata:Record<string,unknown>={}){
 if(!definition||!['line','polyline','bezier','arc'].includes(definition.type))throw Error('Unsupported converted curve definition');
 if(definition.type==='arc'){
  const {origin,x,y,radius,start,sweep}=definition;
  if(![origin,x,y].every(finite)||![radius,start,sweep].every(Number.isFinite)||radius<=0||Math.abs(sweep)<1e-9||Math.abs(sweep)>2*Math.PI+1e-9||Math.abs(length(x)-1)>1e-6||Math.abs(length(y)-1)>1e-6||Math.abs(dot(x,y))>1e-6)throw Error('Invalid converted arc');
 }else if(definition.type==='line'){if(!finite(definition.start)||!finite(definition.end))throw Error('Invalid converted line')}
 else if(definition.type==='polyline'){if(!Array.isArray(definition.vertices)||definition.vertices.length<(definition.closed?3:2)||!definition.vertices.every(finite))throw Error('Invalid converted polyline')}
 else if(definition.type!=='bezier'||!Array.isArray(definition.controls)||![3,4].includes(definition.controls.length)||!definition.controls.every(finite))throw Error('Invalid converted Bézier');
 const c=definedCurve(definition);return {...c,properties:{...provenance(metadata),...c.properties}}
}
export function importedMesh(faces:Primitive[],metadata:Record<string,unknown>):Value{
 if(!Array.isArray(faces)||!faces.length||faces.some(f=>!['triangle','quad'].includes(f.type)||f.points.length!==(f.type==='triangle'?3:4)||!f.points.every(finite)||length(cross(sub(f.points[1],f.points[0]),sub(f.points[2],f.points[0])))<1e-12))throw Error('Invalid or degenerate converted mesh');
 return {kind:'mesh',geometry:faces,properties:{...provenance(metadata),faces:faces.length}};
}
export const rhinoImportCommands:Command[]=[
 {name:'importedPoint',label:'Imported point',category:'Rhino',icon:'CircleDot',ports:[{label:'X',kind:'number',default:0},{label:'Y',kind:'number',default:0},{label:'Z',kind:'number',default:0}],handle:'point'},
 {name:'importedCurve',label:'Imported curve',category:'Rhino',icon:'Spline',ports:[{label:'Curve definition',kind:'json'}]},
 {name:'importedMesh',label:'Imported mesh',category:'Rhino',icon:'Layers',ports:[{label:'Mesh faces',kind:'json'}]}
];
export function importPayload(member:RhinoMember,allowProxy=false):{command:string;args:unknown[];fidelity:string}{
 if(member.kind!=='rhino-reference')throw Error('Choose a referenced Rhino object');
 let conversion=member.conversion,quality='exact native geometry';
 if(!conversion&&allowProxy){
  if(member.geometry.length===1&&member.geometry[0].type==='line'){const points=member.geometry[0].points,closed=length(sub(points[0],points.at(-1)!))<1e-8;conversion={kind:'curve',definition:{type:'polyline',vertices:closed?points.slice(0,-1):points,closed}};quality='sampled polyline, 128 intervals (no guaranteed tolerance)'}
  else if(member.geometry.length&&member.geometry.every(p=>p.type==='triangle'||p.type==='quad')){conversion={kind:'mesh',faces:member.geometry};quality=String(member.properties.status)+'; approximate mesh, no guaranteed tolerance'}
 }
 if(!conversion)throw Error('Unsupported conversion; retained as reference');
 const metadata={...member.properties,conversionFidelity:quality};
 if(conversion.kind==='point')return {command:'importedPoint',args:[...conversion.point,metadata],fidelity:quality};
 if(conversion.kind==='curve')return {command:'importedCurve',args:[conversion.definition,metadata],fidelity:quality};
 return {command:'importedMesh',args:[conversion.faces,metadata],fidelity:quality};
}

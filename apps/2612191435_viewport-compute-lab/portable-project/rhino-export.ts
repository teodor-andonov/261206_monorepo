import {memberAt,selectionEntries,isMemberSelection,curveDefinition,evaluateCurve,tessellateCurve,surfaceDefinition,evaluateSurface,tessellateSurface,cross,sub,length,type Curve,type CurveDefinition,type SurfaceInput,type Value,type Member,type Primitive,type V} from './core.ts';
import {writeRhinoStudy,type NativeStudy} from './native-study.ts';
type Native=any;
export type Occurrence={binding:string;path:string[]};
export type ExportRequest={occurrences:Occurrence[];units:'meters'|'millimeters'|'feet';fidelity:'native-only'|'native-or-tessellated';quality?:{curveToleranceMetres:number;curveMaxSegments:number;uSegments:number;vSegments:number}};
export type ExportRow={address:Occurrence;logicalId:string;name:string;layer:string;kind:string;quality:'native-exact'|'tessellated'|'rejected';detail:string;guid?:string};
export type ExportReport={units:ExportRequest['units'];axis:'Z-up';fidelity:ExportRequest['fidelity'];quality:NonNullable<ExportRequest['quality']>;objects:ExportRow[]};
export const exportQuality={curveToleranceMetres:.0005,curveMaxSegments:2048,uSegments:64,vSegments:16};
const logical=(a:Occurrence)=>JSON.stringify([a.binding,a.path]);
const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
const finite=(v:V)=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const dispose=(x:Native)=>x?.delete?.();
const stringify=(x:unknown)=>JSON.stringify(x,(_k,v)=>typeof v==='bigint'?v.toString():v);
type Item={address:Occurrence;value?:Value|Member};
function occurrences(values:Record<string,Value>,requested:Occurrence[]):Item[]{
 const items=new Map<string,Item>();
 const visit=(address:Occurrence,value?:Value|Member)=>{
  const members=value?.members??[];
  // Collections can have own geometry in addition to children. Shared aggregate primitives
  // are exported only through their actual child occurrences, not again at the parent.
  const childGeometry=new Set<Primitive>();function addChildren(v:Member){for(const p of v.geometry??[])childGeometry.add(p);for(const c of v.members??[])addChildren(c)}
  for(const member of members)addChildren(member);
  const own=(value?.geometry??[]).filter(p=>!childGeometry.has(p));
  if(!members.length||own.length)items.set(logical(address),{address,value:members.length&&own.length?{...value!,geometry:own,members:undefined}:value});
  for(const member of members)visit({binding:address.binding,path:[...address.path,member.id]},member);
 };
 for(const address of requested){if(typeof address.binding!=='string'||!Array.isArray(address.path)||!address.path.every(p=>typeof p==='string'))throw Error('Invalid occurrence address');
  const root=values[address.binding];
  if(root&&isMemberSelection(root)&&!address.path.length){for(const {member,path} of selectionEntries(root))visit({binding:address.binding,path},member);if(!selectionEntries(root).length)visit(address);continue}
  visit(address,address.path.length?(root?memberAt(root,address.path):undefined):root);
 }
 return [...items.values()].sort((a,b)=>compare(logical(a.address),logical(b.address)));
}
export function export3dm(r:Native,values:Record<string,Value>,request:ExportRequest):{bytes:Uint8Array;report:ExportReport}{
 if(!request.occurrences.length)throw Error('Select named outputs for 3DM export');
 if(!['native-only','native-or-tessellated'].includes(request.fidelity)||!['meters','millimeters','feet'].includes(request.units))throw Error('Choose valid units and fidelity');
 const q=request.quality??exportQuality;
 if(!Number.isFinite(q.curveToleranceMetres)||q.curveToleranceMetres<=0||!Number.isInteger(q.curveMaxSegments)||q.curveMaxSegments<4||q.curveMaxSegments>4096||!Number.isInteger(q.uSegments)||q.uSegments<1||q.uSegments>128||!Number.isInteger(q.vSegments)||q.vSegments<1||q.vSegments>64)throw Error('Invalid independent export quality');
 const doc=new r.File3dm(),table=doc.objects(),layers=doc.layers();
 const scale=request.units==='millimeters'?1000:request.units==='feet'?1/.3048:1;
 const p=(v:V)=>{if(!finite(v))throw Error('Non-finite geometry');return v.map(n=>n*scale)};
 const report:ExportReport={units:request.units,axis:'Z-up',fidelity:request.fidelity,quality:{...q},objects:[]};
 const layerIds=new Map<string,{index:number;id:string}>();
 function layerIndex(name:string){
  let parent:string|undefined,path='';for(const part of name.split('::')){if(!part.trim())throw Error('Invalid empty layer name');path+=(path?'::':'')+part;
  if(!layerIds.has(path)){const layer=new r.Layer();try{layer.name=part;if(parent)layer.parentLayerId=parent;const index=layers.add(layer),added=layers.findIndex(index);try{if(index<0||!added)throw Error('Failed to add layer '+path);layerIds.set(path,{index,id:added.id})}finally{dispose(added)}}finally{dispose(layer)}}
  parent=layerIds.get(path)!.id}
  return layerIds.get(name)!.index;
 }
 const fallback=(detail:string)=>{if(request.fidelity==='native-only')throw Error('Explicit tessellation required: '+detail);return detail};
 try{
 doc.settings().modelUnitSystem=r.UnitSystem[request.units==='millimeters'?'Millimeters':request.units==='feet'?'Feet':'Meters'];
 for(const {address,value} of occurrences(values,request.occurrences)){
  const props=value?.properties??{},name=typeof props.name==='string'&&props.name?props.name:address.binding+address.path.map(x=>'['+JSON.stringify(x)+']').join('');
  const layer=typeof props.layer==='string'&&props.layer?props.layer:'Lab::'+(value?.kind??'Unknown');
  const row:ExportRow={address,logicalId:logical(address),name,layer,kind:value?.kind??'missing',quality:'rejected',detail:'Unresolved or unsupported output'};report.objects.push(row);
  let attributes:Native,native:Native;
  try{
   if(!value)throw Error('Missing occurrence');
   if(['canopy-sheet','trimmed-face','trim-edge'].includes(value.kind)&&request.fidelity==='native-only')throw Error('Native 3DM trims are unsupported by Rhino 8.35.0. The underlying surface omits the opening.');
   if(value.kind.startsWith('rhino-'))throw Error('Reference only; import a deliberate copy before exporting');
   attributes=new r.ObjectAttributes();attributes.name=name;attributes.layerIndex=layerIndex(layer);
   const original=props.rhino as Record<string,unknown>|undefined;
   const userText=(original?.userText??props.userText) as Record<string,unknown>|undefined;
   if(userText)for(const [key,val] of Object.entries(userText))if(!key.startsWith('Lab::'))attributes.setUserString(key,typeof val==='string'?val:stringify(val));
   attributes.setUserString('Lab::logicalId',row.logicalId);attributes.setUserString('Lab::address',stringify(address));
   attributes.setUserString('Lab::properties',stringify(props));if('source' in value&&value.source)attributes.setUserString('Lab::source',String(value.source));
   if(original)attributes.setUserString('Lab::originalRhino',stringify(original));
   let guid:string;
   const tag=(quality:ExportRow['quality'],detail:string)=>{row.quality=quality;row.detail=detail;attributes.setUserString('Lab::fidelity',quality);attributes.setUserString('Lab::detail',detail)};
   if('nativeStudy' in value && value.nativeStudy && (value.kind==='native-curve-study'||value.kind==='native-face-study')){
    const study=value.nativeStudy as NativeStudy;
    native=writeRhinoStudy(r,study,scale);
    tag('native-exact',study.type==='nurbs-curve'?'Qualified clamped NURBS curve':'Qualified untrimmed NURBS surface');
    guid=study.type==='nurbs-curve'?table.addCurve(native,attributes):table.addSurface(native,attributes);
   }
   else if(value.kind==='point'&&'p' in value){tag('native-exact','Point');guid=table.addPoint(p(value.p as V),attributes)}
   else if(value.kind==='curve'){
    const def=curveDefinition(value as Curve);attributes.setUserString('Lab::definition',stringify(def));
    if(def.type==='nurbs-curve'){native=writeRhinoStudy(r,def,scale);tag('native-exact','Clamped NURBS');guid=table.addCurve(native,attributes)}
    else if(def.type==='line'){native=new r.LineCurve(p(def.start),p(def.end));tag('native-exact','Line');guid=table.addCurve(native,attributes)}
    else if(def.type==='polyline'){tag('native-exact','Polyline');guid=table.addPolyline([...def.vertices,...(def.closed?[def.vertices[0]]:[])].map(p),attributes)}
    else if(def.type==='bezier'&&[3,4].includes(def.controls.length)){native=r.Curve.createControlPointCurve(def.controls.map(p),def.controls.length-1);if(!native?.isValid)throw Error('Rhino rejected Bézier');tag('native-exact','Single-span nonrational Bézier');guid=table.addCurve(native,attributes)}
    else if(def.type==='arc'){
     if(Math.abs(Math.abs(def.sweep)-2*Math.PI)<1e-8){const x=sub(evaluateCurve(def,0),def.origin).map(n=>n/def.radius) as V,y=sub(evaluateCurve(def,.25),def.origin).map(n=>n/def.radius) as V;native=new r.Circle(def.radius*scale);native.plane={origin:p(def.origin),xAxis:x,yAxis:y,zAxis:cross(x,y)};if(!native.isValid)throw Error('Invalid circle');tag('native-exact','Circle (geometric locus)');guid=table.addCircle(native,attributes)}
     else{native=r.Arc.createFromPoints(p(evaluateCurve(def,0)),p(evaluateCurve(def,.5)),p(evaluateCurve(def,1)));if(!native?.isValid)throw Error('Invalid arc');tag('native-exact','Circular arc (geometric locus)');guid=table.addArc(native,attributes)}
    }else{tag('tessellated',fallback('Sampled polyline, configured tolerance '+q.curveToleranceMetres+' m; up to '+q.curveMaxSegments+' segments; cap may limit accuracy'));guid=table.addPolyline(tessellateCurve(def,{tolerance:q.curveToleranceMetres,maxSegments:q.curveMaxSegments}).map(p),attributes)}
   }else if(value.kind==='plane'||value.kind==='surface'){
    const def=surfaceDefinition(value as SurfaceInput);attributes.setUserString('Lab::definition',stringify(def));
    if(def.type==='nurbs-surface'){native=writeRhinoStudy(r,def,scale);tag('native-exact','Untrimmed smooth loft');guid=table.addSurface(native,attributes)}
    else if(def.type==='plane'){
     const corners=[[0,0],[1,0],[1,1],[0,1],[0,0]].map(([u,v])=>p(evaluateSurface(def,u,v)));const boundary=new r.PolylineCurve(corners);
     try{native=r.Brep.createTrimmedPlane({origin:p(def.frame.origin),xAxis:def.frame.x,yAxis:def.frame.y,zAxis:def.frame.z},boundary)}finally{dispose(boundary)}
     if(!native?.isValid)throw Error('Rhino rejected bounded plane');tag('native-exact','Bounded planar B-rep');guid=table.addBrep(native,attributes);
    }else{tag('tessellated',fallback('Surface mesh evaluated at export U='+q.uSegments+', V='+q.vSegments+' per station; not native surface'));native=buildMesh(r,tessellateSurface(def,{uSegments:q.uSegments,vSegments:q.vSegments}),p);guid=table.addMesh(native,attributes)}
   }else if(value.geometry?.length&&value.geometry.every(f=>f.type==='triangle'||f.type==='quad')){
    if(value.kind==='mesh')tag('native-exact','Authored polygon mesh');else tag('tessellated',fallback('Faceted output mesh; authored face vertices, no mathematical surface definition'));
    native=buildMesh(r,value.geometry,p);guid=table.addMesh(native,attributes);
   }else throw Error('Unsupported geometry kind or mixed primitives; no objects silently dropped');
   if(!guid||/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(guid))throw Error('Rhino object table rejected geometry');
   row.guid=guid;
  }catch(e){row.quality='rejected';row.detail=e instanceof Error?e.message:String(e)}finally{dispose(native);dispose(attributes)}
 }
 doc.strings().set('Lab::manifest',stringify(report));
 return {bytes:doc.toByteArray(),report};
 }finally{dispose(doc)}
}
function buildMesh(r:Native,faces:Primitive[],map:(v:V)=>number[]){
 if(!faces.length)throw Error('No mesh faces');const mesh=new r.Mesh(),vertices=mesh.vertices(),table=mesh.faces(),keys=new Map<string,number>();
 try{
  for(const face of faces){if(!['triangle','quad'].includes(face.type)||face.points.length!==(face.type==='triangle'?3:4))throw Error('Unsupported face');
   const ids=face.points.map(v=>{const key=JSON.stringify(v);let index=keys.get(key);if(index===undefined){const nextIndex=Number(vertices.count);vertices.add(...map(v));keys.set(key,nextIndex);index=nextIndex}return index!});
   if(new Set(ids).size!==ids.length)throw Error('Degenerate face');
   if(ids.length===3)table.addTriFace(...ids);else table.addQuadFace(...ids)
  }
  mesh.normals().computeNormals();mesh.compact();if(!mesh.isValid)throw Error('Invalid mesh');return mesh;
 }catch(e){dispose(mesh);throw e}
}

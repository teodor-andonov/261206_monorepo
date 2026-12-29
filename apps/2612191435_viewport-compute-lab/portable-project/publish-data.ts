import {memberAt,memberEntries,isMemberSelection,selectionEntries,keyPath,pathKey,type Value,type Member} from './core.ts';
import {dataReferences,type DataReference} from './data-references.ts';
import {computeGraph} from './compute-graph.ts';
import {definitions} from './portable-source.ts';
import type {Occurrence} from './rhino-export.ts';
import type {Evaluation,ProjectFiles} from './publication-model.ts';
export type PublicationRequest={name:string;occurrences:Occurrence[];tables:string[];formats?:('json'|'csv'|'svg'|'png'|'pdf'|'3dm')[];views?:string[];pages?:string[];dpi?:number;rhinoFidelity?:'native-only'|'native-or-tessellated'};
export type Artifact={name:string;data:string|Uint8Array;mediaType:string};
const sorted=(a:string,b:string)=>a<b?-1:a>b?1:0;
const address=(r:DataReference):Occurrence=>({binding:r.pick.name,path:r.pick.member?keyPath(r.pick.member):[]});
const logical=(a:Occurrence)=>JSON.stringify([a.binding,a.path]);
export function validatePublication(request:PublicationRequest){
 if(!request||!/^[-_a-zA-Z0-9]+$/.test(request.name)||request.name.length>80)throw Error('Use a publication name with letters, numbers, hyphens or underscores');
 if(!Array.isArray(request.occurrences)||!Array.isArray(request.tables)||request.occurrences.some(a=>typeof a.binding!=='string'||!Array.isArray(a.path)||a.path.some(p=>typeof p!=='string'))||[...request.tables,...(request.views??[]),...(request.pages??[])].some(n=>typeof n!=='string'||!/^[$_a-zA-Z][$_a-zA-Z0-9]*$/.test(n)))throw Error('Invalid named publication outputs');
 if(!request.occurrences.length&&!request.tables.length&&!request.views?.length&&!request.pages?.length)throw Error('Choose named outputs');
 return request;
}
export async function revision(files:ProjectFiles){
 const sha=async(data:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(data))),x=>x.toString(16).padStart(2,'0')).join('');
 const entries=Object.entries(files).filter(([name,data])=>name.endsWith('.ts')||typeof data!=='string').sort(([a],[b])=>sorted(a,b));
 const digests=await Promise.all(entries.map(async([path,data])=>({path,sha256:await sha(typeof data==='string'?new TextEncoder().encode(data):data)})));
 return {sha256:await sha(new TextEncoder().encode(JSON.stringify(digests))),files:digests};
}
export function tableData(model:Evaluation,name:string){
 const table=model.values[name];if(table?.kind!=='table')throw Error('Missing named schedule: '+name);
 const props=table.properties??{},rows=props.rows;if(!Array.isArray(rows)||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('Invalid named schedule: '+name);
 const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))],rawAddresses=props.rowAddresses as string[]|undefined,index=dataReferences(model.values);
 const rowAddresses=rawAddresses?.map(ref=>{const r=index.resolve(ref);return {expression:ref,address:r?address(r):null}});
 const rowIds=rows.map((r,i)=>rawAddresses?.[i]??r.id??r.key??r.mark??i);
 return {name,columns:keys,rows,rowIds,rowAddresses,metadata:Object.fromEntries(Object.entries(props).filter(([k])=>!['rows','rowAddresses'].includes(k)))};
}
function csvField(value:unknown){const text=value===null||value===undefined?'':typeof value==='object'?JSON.stringify(value):String(value);return /[",\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text}
export function scheduleCsv(model:Evaluation,name:string){
 const {columns,rows,rowIds}=tableData(model,name);let identity='_rowId';while(columns.includes(identity))identity='_'+identity;
 return [[identity,...columns],...rows.map((row,i)=>[rowIds[i],...columns.map(k=>row[k])])].map(r=>r.map(csvField).join(',')).join('\r\n')+'\r\n';
}
export async function geometryJson(model:Evaluation,files:ProjectFiles,request:PublicationRequest){
 validatePublication(request);const source=files['project.ts'];if(typeof source!=='string')throw Error('Missing project.ts');
 const index=dataReferences(model.values),defs=definitions(source),graph=new Map(computeGraph(source,model).map(n=>[n.name,n]));
 const selected=new Map<string,{address:Occurrence;value?:Value|Member;expression?:string}>();
 const add=(a:Occurrence,v?:Value|Member,expression?:string)=>selected.set(logical(a),{address:a,value:v,expression});
 for(const a of request.occurrences){
  const root=model.values[a.binding],v=a.path.length?(root?memberAt(root,a.path):undefined):root;
  const ref=index.pick({name:a.binding,member:a.path.length?pathKey(a.path):undefined});
  add(a,v,ref?.expression);
  if(v){for(const {member,path} of memberEntries(v,a.path)){const sub={binding:a.binding,path};add(sub,member,index.pick({name:a.binding,member:pathKey(path)})?.expression)}
   if(isMemberSelection(v))for(const {member,path} of selectionEntries(v)){const sub={binding:a.binding,path};add(sub,member);}
  }
 }
 // Provenance follows only statically resolved source references, not guessed data relationships.
 const visited=new Set<string>(),dependencies=new Map<string,unknown>();
 function provenance(name:string):boolean{
  if(visited.has(name))return !!(dependencies.get(name) as {partial?:boolean}|undefined)?.partial;
  visited.add(name);const d=defs.get(name),node=graph.get(name),args=d?.callee?d.args:d?[d.value]:[];
  const inputs=args.map((arg,i)=>({expression:arg.text,...(arg.literal!==undefined?{literal:arg.literal}:{}),references:(node?.inputs.find(n=>n.index===i)?.refs??[]).map(r=>({address:address(r),expression:r.expression})),partial:!!node?.inputs.find(n=>n.index===i)?.partial||!arg.editable}));
  let partial=!d||!node||!!node.partial||!!d?.callee&&!model.commands.some(c=>c.name===d.command);for(const input of inputs)for(const ref of input.references)partial=provenance(ref.address.binding)||partial;
  dependencies.set(name,{binding:name,source:'project.ts',callee:d?.callee,expression:d?.value.text,span:d?{from:d.from,to:d.to}:undefined,inputs,partial});return partial;
 }
 const objects=[...selected.values()].sort((a,b)=>sorted(logical(a.address),logical(b.address))).map(({address:a,value:v,expression})=>{
  const partial=provenance(a.binding);if(!v)return {address:a,logicalId:logical(a),fidelity:'rejected',diagnostic:'Missing occurrence',partial};
  const aliases=new Map<string,Occurrence>();for(const primitive of v.geometry??[])for(const pick of index.occurrences.get(primitive)??[]){const alias={binding:pick.name,path:pick.member?keyPath(pick.member):[]};if(logical(alias)!==logical(a))aliases.set(logical(alias),alias)}
  const definition='definition' in v?v.definition:undefined;
  const fidelity=v.kind==='rhino-reference'?(String(v.properties?.status).includes('preview')?'reference-preview':'tessellated'):definition||v.kind==='point'||v.kind==='plane'||v.kind==='mesh'?'exact-definition':v.geometry?.length?'faceted':'data';
  return {address:a,logicalId:logical(a),expression,kind:v.kind,fidelity,partial,properties:v.properties??{},definition,geometry:v.geometry??[],source:'source' in v?v.source:undefined,sharedPrimitiveOccurrences:[...aliases.values()].sort((x,y)=>sorted(logical(x),logical(y))),...(isMemberSelection(v)?{selectedPaths:v.paths}:{}),children:(v.members??[]).map(m=>({binding:a.binding,path:[...a.path,m.id]}))};
 });
 return {schema:'vcl-publication-1',units:{model:'metres',axis:'Z-up',propertyUnits:'See named properties and schedule metadata'},revision:await revision(files),requested:request.occurrences,objects,sourceDependencies:[...dependencies.values()],tables:[...new Set(request.tables)].map(n=>tableData(model,n)),diagnostics:objects.filter(x=>x.fidelity==='rejected'||x.partial).map(x=>({address:x.address,reason:x.fidelity==='rejected'?'Missing occurrence':'Partial source provenance'}))};
}
export async function publishData(model:Evaluation,files:ProjectFiles,request:PublicationRequest):Promise<Artifact[]>{
 validatePublication(request);const formats=request.formats??['json','csv'],artifacts:Artifact[]=[];
 if(formats.includes('json'))artifacts.push({name:request.name+'.json',data:JSON.stringify(await geometryJson(model,files,request),null,2)+'\n',mediaType:'application/json'});
 if(formats.includes('csv'))for(const n of new Set(request.tables))artifacts.push({name:request.name+'-'+n+'.csv',data:scheduleCsv(model,n),mediaType:'text/csv'});
 return artifacts;
}

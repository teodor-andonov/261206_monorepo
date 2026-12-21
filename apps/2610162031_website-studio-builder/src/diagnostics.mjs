import {validate} from './model.mjs';
import {fieldDiagnostics} from './field-contract.mjs';
import {authoringScopes,walkNodes,findUses} from './dependencies.mjs';
import {collectPages} from './render.mjs';
export function inspectProject(data){
 const diagnostics=[];
 try{validate(data)}catch(error){diagnostics.push(...(error.diagnostics||[{severity:'error',code:/Duplicate.*(?:route|slug)/i.test(error.message)?'route-conflict':'invalid-model',scope:'project',path:'/',message:error.message}]))}
 if(Array.isArray(data?.collections)&&Array.isArray(data?.assets))for(const d of fieldDiagnostics(data))if(!diagnostics.some(x=>x.path===d.path&&x.code===d.code))diagnostics.push(d);
 let routes=[],usages=[];
 if(!diagnostics.some(d=>d.severity==='error'))try{
  routes=collectPages(data).map(p=>p.route);
  for(const s of authoringScopes(data))walkNodes(s.blocks,n=>{
   if(n.type==='image'&&typeof n.source==='string'&&!n.source.includes('{{')&&!data.assets.some(a=>a.id===n.source))diagnostics.push({severity:'warning',code:'missing-image',scope:s.kind+':'+s.id,path:s.kind+'/'+s.id+'/'+n.id+'/source',message:'Image asset not found: '+n.source});
   for(const key of ['text','source','href'])if(typeof n[key]==='string')for(const match of n[key].matchAll(/\{\{\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}/g)){
    const field=match[1];
    const c=s.collection?data.collections.find(c=>c.id===s.collection):s.object.collection?data.collections.find(c=>c.id===s.object.collection):null;
    if((s.kind==='page'&&!Object.hasOwn(s.object,field))||(c&&!c.fields.some(f=>f.key===field)&&!['id','publicationStatus'].includes(field)))diagnostics.push({severity:'warning',code:'missing-binding',scope:s.kind+':'+s.id,path:s.kind+'/'+s.id+'/'+n.id+'/'+key,message:'Binding has no declared property: '+field});
   }
  });
  for(const [kind,list] of [['template',data.templates],['component',data.components],['style',data.site.design?.styles||[]]])for(const object of list)usages.push({kind,id:object.id,uses:findUses(data,kind,object.id)});
 }catch(error){diagnostics.push({severity:'error',code:'render-context',scope:'project',path:'/',message:error.message})}
 return {version:1,valid:!diagnostics.some(d=>d.severity==='error'),diagnostics,routes,usages};
}

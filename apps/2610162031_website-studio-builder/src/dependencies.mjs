import {findAssetUses} from './asset-usage.mjs';
export function authoringScopes(data){
 return [
  ...data.pages.map(p=>({kind:'page',id:p.id,label:p.title,object:p,blocks:p.composition?[p.composition]:p.blocks})),
  ...data.templates.map(p=>({kind:'template',id:p.id,label:p.name,object:p,blocks:p.blocks})),
  ...data.components.map(p=>({kind:'component',id:p.id,label:p.name,object:p,blocks:p.blocks})),
  ...data.collections.flatMap(c=>c.records.map(r=>({kind:'record',id:r.id,collection:c.id,label:r.title,object:r,blocks:r.composition?[r.composition]:[]})))
 ];
}
export function walkNodes(blocks,visit){for(const n of blocks||[]){visit(n);walkNodes(n.children,visit)}}
export function findUses(data,kind,id){
 if(kind==='asset')return findAssetUses(data,id,{details:true});
 const uses=[];
 for(const s of authoringScopes(data)){
  let used=false;
  if(kind==='template'&&s.object.template===id)used=true;
  if(kind==='component'&&Object.values(s.object.chrome||{}).includes(id))used=true;
  walkNodes(s.blocks,n=>{if(kind==='component'&&(n.reference===id||n.source?.template===id))used=true;if(kind==='style'&&n.styleRef===id)used=true});
  if(used)uses.push({kind:s.kind,id:s.id,collection:s.collection,label:s.label});
 }
 if(kind==='component'&&Object.values(data.site.chrome||{}).includes(id))uses.push({kind:'dashboard',label:'Site navigation/footer'});
 if(kind==='template')for(const c of data.collections)if([c.defaultTemplate,c.compositionTemplate,...Object.values(c.formatTemplates||{})].includes(id))uses.push({kind:'collection',id:c.id,label:c.name+' settings'});
 return uses;
}
export function fieldUses(data,collectionId,key){
 const binding=new RegExp('\\{\\{\\s*'+key+'\\s*\\}\\}');
 const uses=[];
 for(const s of authoringScopes(data)){
  if(s.kind==='record'&&s.collection!==collectionId)continue;
  if(s.kind==='template'&&s.object.collection&&s.object.collection!==collectionId)continue;
  walkNodes(s.blocks,n=>{if(binding.test(JSON.stringify(n)))uses.push(s.label+' / '+n.id)});
 }
 return [...new Set(uses)];
}

// Legacy files are read without mutation. New authoring writes explicit intent.
export const PUBLICATION_STATES=['Draft','Published'];
export function publicationStatus(object,{page=false}={}){
 if(!object||typeof object!=='object')return 'Draft';
 if(object.publicationStatus!==undefined)return object.publicationStatus;
 return page?(object.status==='Published'?'Published':'Draft'):(object.status==='Draft'?'Draft':'Published');
}
export const isPublished=(object,options)=>publicationStatus(object,options)==='Published';
export function migratePublication(data){
 const next=structuredClone(data);
 for(const p of next.pages)p.publicationStatus=publicationStatus(p,{page:true});
 for(const c of next.collections)for(const r of c.records)r.publicationStatus=publicationStatus(r);
 return next;
}

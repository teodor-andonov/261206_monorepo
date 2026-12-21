// The small, shared vocabulary for collection properties. Empty optional values
// remain useful while composing; structural values are validated by the model.
export const FIELD_TYPES=['text','textarea','number','boolean','tags','select','date','asset'];
export const fieldOptions=f=>typeof f.options==='string'?f.options.split(',').map(x=>x.trim()).filter(Boolean):Array.isArray(f.options)?f.options:[];
export function fieldDiagnostics(data){
 const out=[];
 const add=(code,scope,path,message)=>out.push({severity:'error',code,scope,path,message});
 for(const c of Array.isArray(data?.collections)?data.collections:[]){
  if(!c||!Array.isArray(c.fields)||!Array.isArray(c.records)){add('collection-schema','project','collections','A collection needs property and record arrays.');continue}
  const keys=new Set();
  for(const f of c.fields||[]){
   if(!f||typeof f!=='object'){add('field-definition',`collection:${c.id}`,`collections/${c.id}/fields`,'Invalid property definition.');continue}
   const path=`collections/${c.id}/fields/${f.key}`;
   if(typeof f.key!=='string'||!/^[A-Za-z][A-Za-z0-9_]*$/.test(f.key))add('field-key',`collection:${c.id}`,path,'Property keys must be simple identifiers.');
   if(keys.has(f.key))add('duplicate-field',`collection:${c.id}`,path,'Property keys must be unique.');
   keys.add(f.key);
   if(['id','publicationStatus','composition','template','detailPage','__proto__','constructor','prototype'].includes(f.key))add('reserved-field',`collection:${c.id}`,path,'This key is reserved for the authoring model.');
   if(f.required!==undefined&&typeof f.required!=='boolean')add('field-required',`collection:${c.id}`,path,'Required must be a boolean.');
   if(!FIELD_TYPES.includes(f.type))add('field-type',`collection:${c.id}`,path,'Unsupported property type: '+f.type);
   const options=fieldOptions(f);
   if(f.type==='select'&&((typeof f.options!=='string'&&!Array.isArray(f.options))||options.some(x=>typeof x!=='string')||new Set(options).size!==options.length))add('field-options',`collection:${c.id}`,path,'Select options must be unique strings.');
   for(const r of c.records||[]){
    if(!r||typeof r!=='object')continue;
    const v=r[f.key],scope=`record:${c.id}/${r.id}`,p=`collections/${c.id}/records/${r.id}/${f.key}`;
    if(v===undefined||v===null||v===''){
     if(f.required===true)add('required-field',scope,p,'This property is required.');
     continue;
    }
    let valid=true;
    if(f.type==='number')valid=typeof v==='number'&&Number.isFinite(v);
    else if(f.type==='boolean')valid=typeof v==='boolean';
    else if(f.type==='tags')valid=Array.isArray(v)&&v.every(x=>typeof x==='string');
    else if(FIELD_TYPES.includes(f.type))valid=typeof v==='string';
    if(valid&&f.type==='select')valid=options.includes(v);
    if(valid&&f.type==='date')valid=/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
    if(valid&&f.type==='asset')valid=data.assets.some(a=>a.id===v);
    if(!valid)add('field-value',scope,p,`Invalid ${f.label||f.key}: expected ${f.type}${f.type==='select'?' ('+options.join(', ')+')':''}.`);
   }
  }
  for(const key of ['title','slug'])if(!keys.has(key))add('structural-field',`collection:${c.id}`,`collections/${c.id}/fields/${key}`,'The '+key+' property is required by this collection.');
 }
 return out;
}

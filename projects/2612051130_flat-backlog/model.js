export const KINDS = ['note', 'object', 'project', 'stream', 'task', 'idea', 'decision', 'question'];
export const STATES = ['now','blocked','ready','next','later','done'];
export const DEFAULT_VIEWS = [
  {id:'focus', label:'Focus', layout:'board', filter:{status:['blocked','now','ready','next']}, group:'status', sort:'title', direction:'asc'},
  {id:'all', label:'All Entries', layout:'list', filter:{}, group:'', sort:'title', direction:'asc'}
];

export const PROPERTY_TYPES=['Text','Number','Checkbox','Date','Select','Link','Links','Array','Any'];
const reserved=new Set(['id','title','kind','notes','createdAt','updatedAt','__proto__','constructor','prototype']);
export const validKey=k=>typeof k==='string'&&!!k.trim()&&!reserved.has(k)&&k===k.trim();
export const DEFAULT_TYPES=[
  {id:'note',label:'Note',emoji:'📝',properties:[]},
  {id:'object',label:'Object',emoji:'◻️',properties:[]},
  {id:'project',label:'Project',emoji:'📁',properties:[]},
  {id:'stream',label:'Stream',emoji:'◉',properties:[{key:'project',type:'Link'}]},
  {id:'task',label:'Task',emoji:'☐',properties:[{key:'status',type:'Select',options:STATES},{key:'project',type:'Link'},{key:'stream',type:'Link'}]},
  {id:'idea',label:'Idea',emoji:'💡',properties:[]},
  {id:'decision',label:'Decision',emoji:'◆',properties:[]},
  {id:'question',label:'Question',emoji:'❓',properties:[]}
];
export const GENERIC_VIEWS=[
  {id:'all',label:'All',layout:'list',filter:{},group:'',sort:'title',direction:'asc'},
  {id:'board',label:'Board',layout:'board',filter:{},group:'kind',sort:'title',direction:'asc'},
  {id:'table',label:'Table',layout:'table',filter:{},group:'',sort:'title',direction:'asc'},
  {id:'cards',label:'Cards',layout:'cards',filter:{},group:'',sort:'title',direction:'asc'}
];
export const emptyDocument=()=>({version:1,title:'Untitled',types:structuredClone(DEFAULT_TYPES),entries:[],views:structuredClone(GENERIC_VIEWS)});
export const typeOf=(doc,id)=>doc.types.find(t=>t.id===id);
export const typeLabel=(doc,id)=>typeOf(doc,id)?.label||id;
export function inferType(v,hint){
  if(v===null||v===undefined)return PROPERTY_TYPES.includes(hint)?hint:'Any';
  if(isLink(v))return 'Link';
  if(Array.isArray(v))return (hint==='Links'||(v.length>0&&v.every(isLink)))?'Links':'Array';
  return typeof v==='number'?'Number':typeof v==='boolean'?'Checkbox':'Text';
}
export function acceptsValue(type,value,options=[]){
  if(value===undefined||value===null)return true;
  if(type==='Any')return propertyValue(value);
  if(type==='Text')return string(value);
  if(type==='Select')return string(value)&&(value===''||options.includes(value));
  if(type==='Date')return string(value)&&(value===''||/^\d{4}-\d{2}-\d{2}$/.test(value));
  if(type==='Number')return typeof value==='number'&&Number.isFinite(value);
  if(type==='Checkbox')return typeof value==='boolean';
  if(type==='Link')return isLink(value);
  if(type==='Links')return Array.isArray(value)&&value.every(isLink);
  if(type==='Array')return Array.isArray(value)&&propertyValue(value);
  return false;
}
const emptyValue=v=>v==null||v===''||(Array.isArray(v)&&!v.length)||(isLink(v)&&!v.ref);
function normalizeProperty(p){
  if(!object(p)||!validKey(p.key)||!PROPERTY_TYPES.includes(p.type))throw Error('Invalid type property definition.');
  return {key:p.key,type:p.type,...(p.type==='Select'?{options:[...new Set((Array.isArray(p.options)?p.options:[]).filter(string).filter(Boolean))]}:{})};
}
function normalizeTypes(d){
  const declared=Array.isArray(d.types);
  const map=new Map();
  if(declared){
    for(const t of d.types){
      if(!object(t)||!string(t.id)||!t.id.trim()||map.has(t.id)||!string(t.label)||!t.label.trim()||!Array.isArray(t.properties))throw Error('Invalid or duplicate entry type.');
      const properties=t.properties.map(normalizeProperty);
      if(new Set(properties.map(p=>p.key)).size!==properties.length)throw Error('Duplicate type property.');
      map.set(t.id,{id:t.id,label:t.label,emoji:string(t.emoji)?t.emoji:'',properties});
    }
  }else{
    // Legacy documents use per-entry properties. Infer the union without changing values.
    for(const t of structuredClone(DEFAULT_TYPES))map.set(t.id,t);
  }
  for(const e of d.entries){
    if(!map.has(e.kind))map.set(e.kind,{id:e.kind,label:e.kind,emoji:'',properties:[]});
    const t=map.get(e.kind);
    for(const [key,value] of Object.entries(e.properties)){
      if(!validKey(key))continue; // Legacy reserved keys remain in the JSON untouched.
      let p=t.properties.find(x=>x.key===key);
      const inferred=inferType(value,e.propertyTypes?.[key]);
      if(!p){p={key,type:inferred};t.properties.push(p)}
      else if(!acceptsValue(p.type,value,p.options)){
        if(p.type==='Select'&&string(value)){p.options=[...new Set([...p.options,value])]}
        else{p.type='Any';delete p.options}
      }
    }
  }
  d.types=[...map.values()];
  return d;
}
export function stamp(entry,now=new Date().toISOString()){
  entry.updatedAt=now;return entry;
}
export function newEntry(kind,id,title='Untitled',now=new Date().toISOString()){
  return {id,kind,title,properties:{},notes:'',createdAt:now,updatedAt:now};
}
// Update a schema in one operation. Keep compatible values and refuse implicit conversion.
export function applyTypeSchema(doc,id,draft,{allowRemove=false,now=new Date().toISOString()}={}){
  const old=typeOf(doc,id);
  if(!old)throw Error('Type not found.');
  if(!draft.label?.trim())throw Error('Enter a type name.');
  const fields=draft.properties.map(p=>({...normalizeProperty(p),from:p.from??null}));
  if(new Set(fields.map(p=>p.key)).size!==fields.length)throw Error('Property names must be unique within this type.');
  const origins=fields.map(p=>p.from).filter(x=>x!==null);
  if(new Set(origins).size!==origins.length||origins.some(x=>!old.properties.some(p=>p.key===x)))throw Error('Invalid property rename.');
  const rows=doc.entries.filter(e=>e.kind===id);
  const previous=new Set(old.properties.map(p=>p.key));
  const updated=rows.map(e=>{
    const props=Object.fromEntries(Object.entries(e.properties).filter(([k])=>!previous.has(k)));
    for(const p of fields){
      if(p.from===null)continue;
      const v=e.properties[p.from];
      if(!acceptsValue(p.type,v,p.options))throw Error('Cannot change '+p.key+' to '+p.type+': incompatible value in '+e.title+'.');
      if(Object.hasOwn(e.properties,p.from))Object.defineProperty(props,p.key,{value:v,writable:true,enumerable:true,configurable:true});
    }
    for(const key of previous)if(!origins.includes(key)&&!emptyValue(e.properties[key])&&!allowRemove)throw Error('Removing populated properties requires confirmation.');
    return [e,props];
  });
  const schema={id,label:draft.label.trim(),emoji:String(draft.emoji??'').trim(),properties:fields.map(({from,...p})=>p)};
  doc.types[doc.types.indexOf(old)]=schema;
  for(const [e,props] of updated){
    if(JSON.stringify(e.properties)!==JSON.stringify(props)){e.properties=props;stamp(e,now)}
    // Legacy property type hints are now represented in the shared schema.
    if(e.propertyTypes)delete e.propertyTypes;
  }
  // When a property is no longer present in any type, migrate referencing view settings.
  for(const key of previous){
    if(doc.types.some(t=>t.properties.some(p=>p.key===key)))continue;
    const replacement=fields.find(p=>p.from===key)?.key;
    for(const v of doc.views){
      if(v.filter&&Object.hasOwn(v.filter,key)){if(replacement&&!Object.hasOwn(v.filter,replacement))v.filter[replacement]=v.filter[key];delete v.filter[key]}
      if(v.group===key)v.group=replacement||'';
      if(v.sort===key)v.sort=replacement||'title';
      if(v.filterField===key)v.filterField=replacement||'';
      if(Array.isArray(v.columns))v.columns=[...new Set(v.columns.map(c=>c===key?replacement:c).filter(Boolean))];
    }
  }
  return schema;
}
export function changeEntryType(doc,e,id,{allowRemove=false,now=new Date().toISOString()}={}){
  const target=typeOf(doc,id);
  if(!target)throw Error('Type not found.');
  const props={};
  for(const [key,v] of Object.entries(e.properties)){
    const p=target.properties.find(x=>x.key===key);
    if(p&&acceptsValue(p.type,v,p.options))Object.defineProperty(props,key,{value:v,writable:true,enumerable:true,configurable:true});
    else if(!emptyValue(v)&&!allowRemove)throw Error('Changing type would remove populated properties.');
  }
  e.kind=id;e.properties=props;delete e.propertyTypes;stamp(e,now);
}

const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const string = v => typeof v === 'string';
export const link = id => ({ref:id});
export const isLink = value => object(value) && typeof value.ref === 'string';
function propertyValue(v) {
  return v === null || ['string','number','boolean'].includes(typeof v) || isLink(v) || (Array.isArray(v) && v.every(x => !Array.isArray(x) && propertyValue(x)));
}
export function parse(text) {
  const d = JSON.parse(text);
  if (!object(d) || d.version !== 1 || !Array.isArray(d.entries)) throw Error('Expected a Flat Backlog JSON document (version 1).');
  const ids=new Set();
  for (const e of d.entries) {
    if (!object(e) || !string(e.id) || !e.id.trim() || ids.has(e.id) || !string(e.kind) || !e.kind.trim() ||
        !string(e.title) || !e.title.trim() || (e.notes !== undefined && !string(e.notes)) ||
        (e.properties !== undefined && (!object(e.properties) || !Object.values(e.properties).every(propertyValue)))) {
      throw Error('Each entry needs a unique ID, a kind, a title and valid properties.');
    }
    ids.add(e.id);
    e.properties ??= {};
    if(e.createdAt!==undefined&&e.createdAt!==null&&!string(e.createdAt))throw Error('Invalid creation timestamp.');
    if(e.updatedAt!==undefined&&e.updatedAt!==null&&!string(e.updatedAt))throw Error('Invalid edit timestamp.');
  }
  normalizeTypes(d);
  const found = new Map();
  if (Array.isArray(d.views)) for (const v of d.views) {
    if (!object(v) || !string(v.id) || !v.id.trim() || !string(v.label)) continue;
    const filter = object(v.filter) ? v.filter : {};
    found.set(v.id, {...v, filter, layout:['board','list','table','cards'].includes(v.layout)?v.layout:'list'});
  }
  if(!found.size)for(const v of GENERIC_VIEWS)found.set(v.id,structuredClone(v));
  d.views=[...found.values()];
  return d;
}
export const serialize = doc => JSON.stringify(doc,null,2)+'\n';
export const field = (e,k) => ['kind','title','id','notes','createdAt','updatedAt'].includes(k) ? e[k] : (Object.hasOwn(e.properties,k) ? e.properties[k] : undefined);
export const references = value => (Array.isArray(value) ? value : [value]).filter(isLink).map(x=>x.ref);
export function display(value, byId) {
  if (isLink(value)) return byId.get(value.ref)?.title ?? 'Missing: '+value.ref;
  if (Array.isArray(value)) return value.map(x=>display(x,byId)).join(', ');
  return value == null ? '' : String(value);
}
export function keys(entries,types=[]){
  return [...new Set(['title','kind',...types.flatMap(t=>t.properties.map(p=>p.key)),...entries.flatMap(e=>Object.keys(e.properties)).filter(validKey),'createdAt','updatedAt'])];
}
// One ordered property selection for every layout. The title is always visible.
export function visibleProperties(doc,view){
  const available=[...keys(doc.entries,doc.types??[]).filter(k=>k!=='title'),'notes'];
  const defaults=view.layout==='table'?available.filter(k=>k!=='notes'):available.filter(k=>!['kind','createdAt','updatedAt','notes'].includes(k));
  return [...new Set(Array.isArray(view.columns)?view.columns:defaults)].filter(k=>available.includes(k));
}
// Cards reserve a slot for every selected property, even when the entry's type
// does not define it. Lists show only populated values.
export function entryPropertySlots(entry,columns,layout){
  return columns.map(key=>({key,value:field(entry,key),empty:emptyValue(field(entry,key))}))
    .filter(slot=>layout!=='list'||!slot.empty);
}
export function values(entries,key) {
  if (!key) return [];
  const flat = v => Array.isArray(v)?v:[v];
  const set = new Set(entries.flatMap(e=>flat(field(e,key))).filter(v=>v!==null&&v!==undefined&&v!=='').map(v=>isLink(v)?v.ref:String(v)));
  return [...set].sort((a,b)=>a.localeCompare(b));
}
const includes = (value, matches) => (Array.isArray(value)?value:[value]).some(x=>matches.includes(isLink(x)?x.ref:String(x??'')));
export function selectEntries(doc, view, byId = new Map(doc.entries.map(e=>[e.id,e]))) {
  const q = (typeof view.search==='string'?view.search:'').trim().toLocaleLowerCase();
  const list=doc.entries.filter(e=>Object.entries(view.filter??{}).every(([key, matches])=>!Array.isArray(matches)||!matches.length||includes(field(e,key),matches)) &&
    (!q || [e.title,e.kind,e.notes,...Object.values(e.properties).map(value=>display(value,byId))].some(t=>String(t??'').toLocaleLowerCase().includes(q))));
  const sort=typeof view.sort==='string'&&view.sort?view.sort:'title';
  const dir=view.direction==='desc'?-1:1;
  list.sort((a,b)=>{
    const x=field(a,sort),y=field(b,sort);
    return dir*((typeof x==='number'&&typeof y==='number')?x-y:display(x,byId).localeCompare(display(y,byId),undefined,{numeric:true,sensitivity:'base'})) || a.title.localeCompare(b.title);
  });
  return list;
}
export function groupEntries(rows,key,byId,seed=[]) {
  if (!key) return [{key:'',label:'',rows}];
  const g=new Map(seed.map(v=>[v,{key:v,label:byId.get(v)?.title??v,rows:[]}]));
  for (const row of rows) {
    const val=field(row,key);
    const id=isLink(val)?val.ref:(val===undefined||val===null||val===''?'':display(val,byId));
    if (!g.has(id)) g.set(id,{key:id,label:display(val,byId)||'Ungrouped',rows:[]});
    g.get(id).rows.push(row);
  }
  return [...g.values()];
}
export function removeEntry(doc,id) {
  doc.entries = doc.entries.filter(e=>e.id!==id);
  for (const entry of doc.entries) for (const [k,v] of Object.entries(entry.properties)) {
    if (isLink(v)&&v.ref===id){delete entry.properties[k];stamp(entry)}
    if (Array.isArray(v)&&v.some(x=>isLink(x)&&x.ref===id)){entry.properties[k]=v.filter(x=>!isLink(x)||x.ref!==id);stamp(entry)}
  }
}

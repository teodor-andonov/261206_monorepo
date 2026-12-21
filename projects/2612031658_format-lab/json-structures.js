// Experimental, reversible encodings using ordinary JSON syntax.
// The envelope declares the codec. Neither encoding is a JSON standard extension.
const ID_FORMAT = 'format-lab/property-ids/v1';
const TABLE_FORMAT = 'format-lab/json-tables/v1';
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (v,k) => Object.hasOwn(v,k);
function mapObject(entries) {
  const keys = new Set();
  for (const [k] of entries) {
    if (keys.has(k)) throw Error('Duplicate decoded property: '+k);
    keys.add(k);
  }
  return Object.fromEntries(entries);
}
function envelope(v, format, fields) {
  if (!object(v) || v.format !== format || fields.some(k=>!own(v,k))
      || Object.keys(v).length !== fields.length+1) throw Error('Expected '+format+' envelope');
}
export function encodeIDs(value, all=false) {
  const counts=new Map();
  function count(v) {
    if(Array.isArray(v))v.forEach(count);
    else if(object(v))for(const [k,x] of Object.entries(v)){counts.set(k,(counts.get(k)||0)+1);count(x)}
  }
  count(value);
  const names=[...counts].filter(([,n])=>all||n>1).sort((a,b)=>b[1]-a[1]).map(([k])=>k);
  const ids=new Map(names.map((k,i)=>[k,'#'+(i+1)]));
  const properties=Object.fromEntries([...ids].map(([k,id])=>[id,k]));
  function transform(v){
    if(Array.isArray(v))return v.map(transform);
    if(object(v))return Object.fromEntries(Object.entries(v).map(([k,x])=>[ids.get(k)??(k.startsWith('#')?'#'+k:k),transform(x)]));
    return v;
  }
  return {format:ID_FORMAT,properties,data:transform(value)};
}
export function decodeIDs(value) {
  envelope(value,ID_FORMAT,['properties','data']);
  if(!object(value.properties))throw Error('Expected property dictionary');
  const names=new Set();
  for(const [id,k] of Object.entries(value.properties)){
    if(!/^#[1-9][0-9]*$/.test(id)||typeof k!=='string'||names.has(k))throw Error('Invalid or duplicate property dictionary entry');
    names.add(k);
  }
  function expand(v,depth=0){
    if(depth>100)throw Error('Maximum nesting exceeded');
    if(Array.isArray(v))return v.map(x=>expand(x,depth+1));
    if(!object(v))return v;
    return mapObject(Object.entries(v).map(([k,x])=>{
      let key=k;
      if(k.startsWith('##'))key=k.slice(1);
      else if(k.startsWith('#')){
        if(!own(value.properties,k))throw Error('Unknown property ID: '+k);
        key=value.properties[k];
      }
      return [key,expand(x,depth+1)];
    }));
  }
  return expand(value.data);
}
export function encodeTables(value, minimum=3) {
  function transform(v){
    if(Array.isArray(v)){
      if(v.length>=minimum && v.every(object)){
        const cols=Object.keys(v[0]);
        if(cols.length && v.every(row=>Object.keys(row).length===cols.length&&cols.every(k=>own(row,k)))){
          return {$table:{columns:cols,rows:v.map(row=>cols.map(k=>transform(row[k])))}};
        }
      }
      return v.map(transform);
    }
    if(object(v))return Object.fromEntries(Object.entries(v).map(([k,x])=>[k.startsWith('$')?'$'+k:k,transform(x)]));
    return v;
  }
  return {format:TABLE_FORMAT,data:transform(value)};
}
export function decodeTables(value){
  envelope(value,TABLE_FORMAT,['data']);
  let budget=1000000;
  function expand(v,depth=0){
    if(--budget<0||depth>100)throw Error('Expanded table exceeds safety limits');
    if(Array.isArray(v))return v.map(x=>expand(x,depth+1));
    if(!object(v))return v;
    if(own(v,'$table')){
      if(Object.keys(v).length!==1)throw Error('Invalid table marker');
      const t=v.$table;
      if(!object(t)||Object.keys(t).length!==2||!Array.isArray(t.columns)||!t.columns.length||!t.columns.every(k=>typeof k==='string')||new Set(t.columns).size!==t.columns.length||!Array.isArray(t.rows))throw Error('Invalid table columns or rows');
      return t.rows.map(row=>{
        if(!Array.isArray(row)||row.length!==t.columns.length)throw Error('Table row length must match columns');
        return Object.fromEntries(t.columns.map((k,i)=>[k,expand(row[i],depth+1)]));
      });
    }
    return mapObject(Object.entries(v).map(([k,x])=>{
      if(k.startsWith('$')&&!k.startsWith('$$'))throw Error('Unknown reserved table key: '+k);
      return [k.startsWith('$$')?k.slice(1):k,expand(x,depth+1)];
    }));
  }
  return expand(value.data);
}

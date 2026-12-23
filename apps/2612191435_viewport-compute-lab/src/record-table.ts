import type {Value} from '../portable-project/core.ts';
// Generic editor of plain scalar record data in a source binding. No knowledge of geometry or guides.
export type Scalar=string|number|boolean|null;
export type RowRecord=Record<string,Record<string,Scalar>>;
const validKey=(key:string)=>!!key.trim()&&key!=='__proto__';
const scalar=(v:unknown):v is Scalar=>v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function isRowRecord(value:unknown):value is RowRecord{
 return object(value)&&Object.entries(value).every(([key,row])=>validKey(key)&&object(row)&&Object.entries(row).every(([key,v])=>validKey(key)&&scalar(v)));
}
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e};
const makeButton=(label:string,action:()=>void)=>{const b=el('button',label);b.type='button';b.onclick=action;return b};
const defaultValue=(type:string):Scalar=>type==='number'?0:type==='boolean'?false:type==='null'?null:'';
const valueType=(v:Scalar)=>v===null?'null':typeof v;
export function recordTable(input:RowRecord,editable:boolean,onApply:(value:RowRecord)=>Promise<boolean>,onError:(message:string)=>void){
 const host=el('div','','record-editor');let value:RowRecord=JSON.parse(JSON.stringify(input)),saving=false;
 let columnName='',columnType='number',rowName='';
 const columns=()=>[...new Set(Object.values(value).flatMap(row=>Object.keys(row)))];
 const defaultFor=(column:string)=>defaultValue(valueType(Object.values(value).find(r=>Object.hasOwn(r,column))?.[column]??null));
 const clean=()=>JSON.stringify(value)===JSON.stringify(input);
 const render=()=>{
  host.replaceChildren();const cols=columns();const actions=el('div','','record-actions');const apply=makeButton('Apply table',async()=>{if(!isRowRecord(value))return; saving=true;apply.disabled=true;try{if(!await onApply(value)){saving=false;render()}}catch(e){saving=false;onError(String(e));render()}});apply.disabled=!editable||saving||clean();const reset=makeButton('Reset table',()=>{value=JSON.parse(JSON.stringify(input));render()});reset.disabled=!editable||saving||clean();
  const scroll=el('div','','record-scroll'),table=el('table','','record-table'),thead=el('thead'),head=el('tr');head.append(el('th','Name'));
  for(const col of cols){const th=el('th'),name=el('input');name.value=col;name.setAttribute('aria-label','Property name '+col);name.disabled=!editable;name.onchange=()=>{const n=name.value.trim();if(!validKey(n)||n!==col&&cols.includes(n)){onError('Choose a unique property name');name.value=col;return}for(const row of Object.values(value))if(Object.hasOwn(row,col)){const v=row[col];delete row[col];Object.defineProperty(row,n,{value:v,enumerable:true,writable:true,configurable:true})}render()};const remove=makeButton('×',()=>{for(const row of Object.values(value))delete row[col];render()});remove.title='Remove property '+col;remove.setAttribute('aria-label',remove.title);remove.disabled=!editable;th.append(name,remove);head.append(th)}
  head.append(el('th',''));thead.append(head);table.append(thead);const tbody=el('tbody');
  for(const [id,row] of Object.entries(value)){const tr=el('tr'),nameTd=el('td'),name=el('input');name.value=id;name.setAttribute('aria-label','Row name '+id);name.disabled=!editable;name.onchange=()=>{const n=name.value.trim();if(!validKey(n)||n!==id&&Object.hasOwn(value,n)){onError('Choose a unique row name');name.value=id;return}value=Object.fromEntries(Object.entries(value).map(([k,v])=>[k===id?n:k,v]));render()};nameTd.append(name);tr.append(nameTd);
   for(const col of cols){const td=el('td'),present=Object.hasOwn(row,col),v=present?row[col]:defaultFor(col),kind=valueType(v);const input=el('input');input.setAttribute('aria-label',id+' '+col);input.disabled=!editable;input.title=kind+(present?'':' (not set)');input.type=kind==='boolean'?'checkbox':kind==='number'?'number':'text';if(input.type==='checkbox')input.checked=!!v;else{input.value=present?v===null?'null':String(v):'';input.placeholder=present?'':'Not set'}input.step='any';
    input.onchange=()=>{let next:Scalar;if(kind==='boolean')next=input.checked;else if(kind==='number'){if(input.value.trim()===''||!Number.isFinite(Number(input.value))){onError('Enter a finite number');input.value=String(v);return}next=Number(input.value)}else if(kind==='null'){try{const parsed=JSON.parse(input.value);if(!scalar(parsed))throw Error();next=parsed}catch{next=input.value}}else next=input.value;Object.defineProperty(row,col,{value:next,enumerable:true,writable:true,configurable:true});apply.disabled=clean();reset.disabled=clean()};td.append(input);tr.append(td)}
   const td=el('td'),remove=makeButton('×',()=>{delete value[id];render()});remove.setAttribute('aria-label','Remove row '+id);remove.title='Remove row '+id;remove.disabled=!editable;td.append(remove);tr.append(td);tbody.append(tr)}
  table.append(tbody);scroll.append(table);host.append(scroll);
  if(editable){const rows=el('div','','record-actions'),rowInput=el('input');rowInput.placeholder='New row name';rowInput.value=rowName;rowInput.setAttribute('aria-label','New row name');rowInput.oninput=()=>rowName=rowInput.value;const add=makeButton('Add row',()=>{let id=rowName.trim();if(!id){let i=1;while(Object.hasOwn(value,'row'+i))i++;id='row'+i}if(!validKey(id)||Object.hasOwn(value,id)){onError('Choose a unique row name');return}Object.defineProperty(value,id,{value:Object.fromEntries(cols.map(c=>[c,defaultFor(c)])),enumerable:true,writable:true,configurable:true});rowName='';render()});rows.append(rowInput,add);
   const props=el('div','','record-actions'),prop=el('input');prop.placeholder='New property';prop.value=columnName;prop.setAttribute('aria-label','New property name');prop.oninput=()=>columnName=prop.value;const type=el('select');type.setAttribute('aria-label','New property type');for(const k of ['number','boolean','string','null']){const o=el('option',k);o.value=k;type.append(o)}type.value=columnType;type.onchange=()=>columnType=type.value;const addProp=makeButton('Add property',()=>{const n=columnName.trim();if(!validKey(n)||cols.includes(n)||!Object.keys(value).length){onError('Add a row first and use a unique property name');return}for(const row of Object.values(value))Object.defineProperty(row,n,{value:defaultValue(columnType),enumerable:true,writable:true,configurable:true});columnName='';render()});props.append(prop,type,addProp);actions.append(apply,reset);host.append(rows,props,actions)
  }else host.append(el('small','Computed data · read-only','quiet'));
 };
 render();return host
}

export function rowRecordFromValue(value:Value):RowRecord|undefined{
 if(value.kind!=='record'||!value.members)return;
 const entries:[string,Record<string,Scalar>][]=[];
 for(const row of value.members){
  if(row.kind!=='record'||!row.members)return;
  const fields:[string,Scalar][]=[];
  for(const cell of row.members){const v=cell.properties.value;if(!scalar(v)||!['number','boolean','string','null'].includes(cell.kind))return;fields.push([cell.id,v])}
  entries.push([row.id,Object.fromEntries(fields)])
 }
 return Object.fromEntries(entries)
}

import type {Value} from '../portable-project/core.ts';
// Generic editor of plain scalar record data in a source binding. No knowledge of geometry or guides.
export type Scalar=string|number|boolean|null;
export type RowRecord=Record<string,Record<string,Scalar>>;
export const validKey=(key:string)=>!!key.trim()&&key!=='__proto__';
export const scalar=(v:unknown):v is Scalar=>v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function isRowRecord(value:unknown):value is RowRecord{
 return object(value)&&Object.entries(value).every(([key,row])=>validKey(key)&&object(row)&&Object.entries(row).every(([key,v])=>validKey(key)&&scalar(v)));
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

export const defaultValue=(type:string):Scalar=>type==='number'?0:type==='boolean'?false:type==='null'?null:'';
export const valueType=(v:Scalar)=>v===null?'null':typeof v;

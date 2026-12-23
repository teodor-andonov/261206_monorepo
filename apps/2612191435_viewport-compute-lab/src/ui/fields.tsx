import {useState,useEffect,type ComponentProps,type ReactNode} from 'react';
import {Button} from './shadcn/button';
import {Input} from './shadcn/input';
import {Checkbox} from './shadcn/checkbox';
export function Action({children,...props}:ComponentProps<typeof Button>){return <Button variant="outline" size="sm" {...props}>{children}</Button>}
type FieldProps=Omit<ComponentProps<typeof Input>,'value'|'onChange'|'onBlur'> & {value:string;commit:(s:string)=>void};
export function Field({value,commit,...props}:FieldProps){
 const [text,setText]=useState(value);
 useEffect(()=>setText(value),[value]);
 return <Input {...props} value={text} onChange={e=>setText(e.target.value)} onBlur={()=>{if(text!==value){commit(text);setText(value)}}}/>;
}
type CheckProps=Omit<ComponentProps<typeof Checkbox>,'checked'|'onCheckedChange'> & {checked:boolean;onChange:(v:boolean)=>void|Promise<unknown>};
export function Toggle({checked,onChange,...props}:CheckProps){
 const [pending,setPending]=useState<boolean|undefined>();
 return <Checkbox {...props} checked={pending??checked} onCheckedChange={async v=>{setPending(v);try{await onChange(v)}finally{setPending(undefined)}}}/>;
}
export function Choice({name,checked,disabled,onChange,children}:{name:string;checked:boolean;disabled?:boolean;onChange:(v:boolean)=>void|Promise<unknown>;children?:ReactNode}){
 return <div className="choice-row"><Toggle aria-label={name} checked={checked} disabled={disabled} onChange={onChange}/>{children&&<span onClick={()=>{if(!disabled)void onChange(!checked)}}>{children}</span>}</div>
}
export function ChildList({items,onChoose}:{items:{id:string;label:string;kind:string;ref?:string}[];onChoose:(id:string)=>void}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[limit,setLimit]=useState(80);
 const matches=items.filter(i=>(i.id+' '+i.kind+' '+(i.ref??'')).toLowerCase().includes(query.trim().toLowerCase()));
 return <><Action className="output-child-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>Choose child</Action>{open&&<div className="child-list"><Input autoFocus placeholder="Filter children" aria-label="Filter children" value={query} onChange={e=>{setQuery(e.target.value);setLimit(80)}}/><div className="child-options">{matches.slice(0,limit).map(i=><Action key={i.id} aria-label={i.id} data-ref={i.ref} onClick={()=>onChoose(i.id)}>{i.label}<span className="kind">{i.kind}</span></Action>)}{matches.length>limit&&<Action onClick={()=>setLimit(limit+80)}>Show more ({matches.length-limit})</Action>}</div></div>}</>
}


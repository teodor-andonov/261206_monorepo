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
 return <div className="flex min-w-0 items-center gap-2 text-sm"><Toggle aria-label={name} checked={checked} disabled={disabled} onChange={onChange}/>{children&&<span className="cursor-pointer break-all" onClick={()=>{if(!disabled)void onChange(!checked)}}>{children}</span>}</div>
}
export function ChildList({items,onChoose}:{items:{id:string;label:string;kind:string;ref?:string;disabled?:boolean}[];onChoose:(id:string)=>void}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[limit,setLimit]=useState(80);
 const matches=items.filter(i=>(i.id+' '+i.kind+' '+(i.ref??'')).toLowerCase().includes(query.trim().toLowerCase()));
 return <><Action className="w-full justify-start" aria-expanded={open} onClick={()=>setOpen(!open)}>Choose child</Action>{open&&<div className="grid min-w-0 gap-2 rounded-lg border p-2"><Input autoFocus placeholder="Filter children" aria-label="Filter children" value={query} onChange={e=>{setQuery(e.target.value);setLimit(80)}}/><div className="child-options grid max-h-48 gap-1 overflow-auto">{matches.slice(0,limit).map(i=><Action variant="ghost" className="w-full min-w-0 justify-between" key={i.id} aria-label={i.id} data-ref={i.ref} disabled={i.disabled} onClick={()=>onChoose(i.id)}>{i.label}<span className="kind truncate text-xs text-muted-foreground">{i.kind}</span></Action>)}{matches.length>limit&&<Action onClick={()=>setLimit(limit+80)}>Show more ({matches.length-limit})</Action>}</div></div>}</>
}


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

import {useEffect,useState} from 'react';
import {ChevronDown,ChevronRight} from 'lucide-react';
import {Button} from './shadcn/button';
import {Input} from './shadcn/input';
import {containsPath,keyPath,pathKey,type Member,type Value} from '../../portable-project/core';
import type {Pick} from '../viewport';

const pageSize=80;
const label=(member:Member)=>typeof member.access==='number'?'['+member.access+']':String(member.access??member.id);
function shape(value:Value|Member){return value.kind+(value.members?' ('+value.members.length+')':'')}
type TreeProps={name:string;value:Value;selection:Pick;address:(p:Pick)=>string|undefined;canSelect:(p:Pick)=>boolean;roleFor?:(p:Pick)=>string|undefined;onSelect:(p:Pick,additive?:boolean)=>void};

/** One bounded, expandable view of the actual returned data. Only the expanded
 * branches mount their child lists; the exact selected path is always reachable. */
export function OutputTree(props:TreeProps){
 const selected=props.selection.member?keyPath(props.selection.member):[];
 const selectedKey=pathKey(selected);
 const [expanded,setExpanded]=useState<Set<string>>(()=>new Set(selected.slice(0,-1).map((_,i)=>pathKey(selected.slice(0,i+1)))));
 useEffect(()=>{setExpanded(previous=>new Set([...previous,...selected.slice(0,-1).map((_,i)=>pathKey(selected.slice(0,i+1)))]))},[selectedKey]);
 const toggle=(path:string[],open:boolean)=>setExpanded(previous=>{const next=new Set(previous),key=pathKey(path);if(open)next.add(key);else next.delete(key);return next});
 const pick=(path:string[]):Pick=>({name:props.name,...(path.length?{member:pathKey(path)}:{})});
 const root=pick([]);
 return <div className="grid min-w-0 gap-1 max-h-56 overflow-auto pr-1" aria-label="Returned data">
  {props.value.members?.length?<OutputChildren {...props} path={[]} members={props.value.members} expanded={expanded} toggle={toggle}/>:<Button variant={!selected.length?'secondary':'ghost'} size="xs" className="min-w-0 justify-between" data-output-path={pathKey([])} data-focus-role={props.roleFor?.(root)} data-ref={props.address(root)} aria-label={props.name+' output'} aria-current={!selected.length?'true':undefined} disabled={!props.canSelect(root)} onClick={e=>props.onSelect(root,e.ctrlKey||e.metaKey)}><span className="truncate">{props.name}</span><span className="truncate text-xs text-muted-foreground">{shape(props.value)}</span></Button>}
 </div>
}
type ChildrenProps=TreeProps&{path:string[];members:Member[];expanded:ReadonlySet<string>;toggle:(path:string[],open:boolean)=>void};
function OutputChildren(props:ChildrenProps){
 const [query,setQuery]=useState(''),[page,setPage]=useState(0);
 const selected=props.selection.member?keyPath(props.selection.member):[];
 const selectedId=containsPath(props.path,selected)?selected[props.path.length]:undefined;
 const selectedMember=props.members.find(m=>m.id===selectedId);
 const term=query.trim().toLowerCase(),matches=term?props.members.filter(m=>(m.id+' '+m.kind).toLowerCase().includes(term)):props.members;
 const offset=Math.min(page*pageSize,Math.max(0,Math.floor((matches.length-1)/pageSize)*pageSize));const visible=matches.slice(offset,offset+pageSize);
 // A direct viewport pick far beyond the first page must still be visible.
 if(selectedMember&&!visible.includes(selectedMember))visible.push(selectedMember);
 const depth=Math.min(4,props.path.length);
 return <div className="child-options grid min-w-0 gap-0.5" data-output-parent={pathKey(props.path)} style={{marginLeft:depth?8:0}}>
  {props.members.length>pageSize&&<Input className="my-1 h-7" placeholder="Filter outputs" aria-label="Filter children" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/>}
  {visible.map(m=>{
   const path=[...props.path,m.id],key=pathKey(path),pick={name:props.name,member:key},branch=!!m.members?.length,open=props.expanded.has(key),active=key===props.selection.member,disabled=!props.canSelect(pick),address=props.address(pick);
   return <div key={m.id} className="grid min-w-0 gap-0.5">
    <div className="grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)] items-center">
     {branch?<Button size="icon-xs" variant="ghost" aria-label={(open?'Collapse ':'Expand ')+label(m)} aria-expanded={open} onClick={()=>props.toggle(path,!open)}>{open?<ChevronDown/>:<ChevronRight/>}</Button>:<span className="size-4"/>}
     <Button variant={active?'secondary':'ghost'} size="xs" aria-label={m.id} aria-current={active?'true':undefined} data-output-path={key} data-focus-role={props.roleFor?.(pick)} data-ref={address} title={address??label(m)} className={'min-w-0 justify-between gap-1'+(active?' ring-1 ring-inset ring-[var(--focus)]':'')} disabled={disabled} onClick={e=>{if(branch&&!open)props.toggle(path,true);props.onSelect(pick,e.ctrlKey||e.metaKey)}}>
      <span className="min-w-0 flex-1 truncate text-left font-mono">{label(m)}</span><span className="max-w-[55%] truncate text-xs font-normal text-muted-foreground">{shape(m)}</span>
     </Button>
    </div>
    {branch&&open&&<OutputChildren {...props} path={path} members={m.members!}/>}
   </div>
  })}
  {matches.length>pageSize&&<div className="flex items-center justify-between text-xs text-muted-foreground"><Button variant="ghost" size="xs" disabled={!offset} onClick={()=>setPage(offset/pageSize-1)}>Prev</Button><span>{offset+1}–{Math.min(offset+pageSize,matches.length)} / {matches.length}</span><Button variant="ghost" size="xs" disabled={offset+pageSize>=matches.length} onClick={()=>setPage(offset/pageSize+1)}>Next</Button></div>}
  {!matches.length&&<p className="text-xs text-muted-foreground">No matching outputs.</p>}
 </div>
}

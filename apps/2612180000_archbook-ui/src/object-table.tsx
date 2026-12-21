import {memo,useMemo,useState} from "react";
import {ChevronLeft,ChevronRight,Search,ArrowUpDown} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import type {Panel} from "./domain";
type Props={objects:Panel[];selection:string[];onSelect:(id:string|null,additive:boolean)=>void;onPatch:(ids:string[],patch:Partial<Panel>)=>void};
type SortKey="id"|"name"|"row"|"material";
const pageSize=100;
const ObjectRow=memo(function ObjectRow({object:o,selected,onSelect,onPatch}:{object:Panel;selected:boolean;onSelect:Props["onSelect"];onPatch:Props["onPatch"]}){
  return <tr aria-selected={selected} data-object-id={o.id} className={selected?"selected-row":""}>
    <td className="object-key"><button aria-label={"Select "+o.id} aria-pressed={selected} onClick={e=>onSelect(o.id,e.shiftKey||e.ctrlKey||e.metaKey)}>{o.id}</button></td>
    <td><input key={o.name} className="cell-input" aria-label={"Name "+o.id} defaultValue={o.name} onFocus={()=>{if(!selected)onSelect(o.id,false)}} onBlur={e=>{if(e.target.value!==o.name)onPatch([o.id],{name:e.target.value})}} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/></td>
    <td>{o.row}</td><td>{o.column}</td>
    <td><select className="cell-input" aria-label={"Material "+o.id} value={o.material} onFocus={()=>{if(!selected)onSelect(o.id,false)}} onChange={e=>onPatch([o.id],{material:e.target.value})}><option>Glass</option><option>Aluminium</option></select></td>
    <td><input key={o.tags.join(",")} className="cell-input" aria-label={"Tags "+o.id} defaultValue={o.tags.join(", ")} onFocus={()=>{if(!selected)onSelect(o.id,false)}} onBlur={e=>{const tags=e.target.value.split(",").map(s=>s.trim()).filter(Boolean);if(tags.join(",")!==o.tags.join(","))onPatch([o.id],{tags})}} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/></td>
    <td><input type="checkbox" aria-label={"Visible "+o.id} checked={o.visible} onChange={e=>onPatch([o.id],{visible:e.target.checked})}/></td>
  </tr>
});
export function ObjectTable({objects,selection,onSelect,onPatch}:Props){
  const [query,setQuery]=useState(""),[material,setMaterial]=useState("all"),[selectedOnly,setSelectedOnly]=useState(false),[sort,setSort]=useState<{key:SortKey;direction:1|-1}>({key:"id",direction:1}),[page,setPage]=useState(0);
  const selected=useMemo(()=>new Set(selection),[selection]);
  const rows=useMemo(()=>{const q=query.trim().toLowerCase();return objects.filter(o=>(!selectedOnly||selected.has(o.id))&&(material==="all"||o.material===material)&&(!q||[o.id,o.name,o.material,...o.tags].join(" ").toLowerCase().includes(q))).sort((a,b)=>{const x=a[sort.key],y=b[sort.key];return sort.direction*(typeof x==="number"&&typeof y==="number"?x-y:String(x).localeCompare(String(y),undefined,{numeric:true}))})},[objects,selected,query,material,selectedOnly,sort]);
  const maxPage=Math.max(0,Math.ceil(rows.length/pageSize)-1),current=Math.min(page,maxPage);
  const changeSort=(key:SortKey)=>{setSort(s=>({key,direction:s.key===key&&s.direction===1?-1:1}));setPage(0)};
  return <div className="table-editor"><div className="editor-title"><div><h2>Objects</h2><p>Inspect, filter and edit the model records.</p></div><span className="count-pill">{objects.length} objects</span></div><div className="table-tools"><div className="table-search"><Search size={15}/><Input aria-label="Filter table" placeholder="Search names, IDs, tags…" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></div><select aria-label="Filter by material" value={material} onChange={e=>{setMaterial(e.target.value);setPage(0)}}><option value="all">All materials</option><option>Glass</option><option>Aluminium</option></select><label className="filter-toggle"><input type="checkbox" checked={selectedOnly} onChange={e=>{setSelectedOnly(e.target.checked);setPage(0)}}/>Selected only</label></div>
    <div className="table-scroll"><table className="object-table"><thead><tr>{(["id","name","row"] as const).map(key=><th key={key} aria-sort={sort.key===key?(sort.direction===1?"ascending":"descending"):"none"}><button onClick={()=>changeSort(key)}>{key==="id"?"ID":key==="row"?"Level":"Name"}<ArrowUpDown size={12}/></button></th>)}<th>Bay</th><th aria-sort={sort.key==="material"?(sort.direction===1?"ascending":"descending"):"none"}><button onClick={()=>changeSort("material")}>Material<ArrowUpDown size={12}/></button></th><th>Tags</th><th>Visible</th></tr></thead><tbody>{rows.slice(current*pageSize,(current+1)*pageSize).map(o=><ObjectRow key={o.id} object={o} selected={selected.has(o.id)} onSelect={onSelect} onPatch={onPatch}/>)}</tbody></table>{!rows.length&&<div className="table-empty">No matching objects. Clear the filters to continue.</div>}</div>
    <div className="table-footer"><span>{rows.length?current*pageSize+1:0}–{Math.min(rows.length,(current+1)*pageSize)} of {rows.length} · {selection.length} selected</span><div><Button aria-label="Previous page" size="icon" variant="ghost" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></Button><span>{current+1}/{maxPage+1}</span><Button aria-label="Next page" size="icon" variant="ghost" disabled={current===maxPage} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></Button></div></div>
  </div>
}

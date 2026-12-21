import {FileCode,Info} from "lucide-react";
import type {Module} from "./domain";
export function ModelEditor({module,onChange}:{module:Module;onChange:(draft:string)=>void}){
  return <div className="model-editor"><div className="editor-title"><div><h2>{module.name}</h2><p>Module source · editable local draft</p></div><span className="count-pill"><FileCode size={13}/> facade.ts</span></div>
    <div className="editor-notice"><Info size={15}/><span>Source is not evaluated in this prototype. Parameters in the inspector are independent editable inputs; the geometry is a fixed fixture.</span></div>
    <div className="code-area"><div aria-hidden="true" className="line-numbers">{module.draft.split("\n").map((_,i)=><div key={i}>{i+1}</div>)}</div><textarea spellCheck={false} autoCapitalize="off" aria-label="Module source draft" value={module.draft} onChange={e=>onChange(e.target.value)} onScroll={e=>{const lines=e.currentTarget.previousElementSibling;if(lines)lines.scrollTop=e.currentTarget.scrollTop}}/></div>
    <div className="table-footer"><span>TypeScript · draft only</span><span>{module.draft.split("\n").length} lines · in memory</span></div></div>
}

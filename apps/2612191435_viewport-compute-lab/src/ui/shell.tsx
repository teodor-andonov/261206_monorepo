import {Button} from './shadcn/button';
import {Input} from './shadcn/input';
import {NativeSelect,NativeSelectOption} from './shadcn/native-select';
import {Checkbox} from './shadcn/checkbox';
import {Label} from './shadcn/label';
import {Badge} from './shadcn/badge';
import {Tabs,TabsList,TabsTrigger} from './shadcn/tabs';
import {Separator} from './shadcn/separator';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from './shadcn/dialog';
import {renderRegion} from './mount';
import {ResizablePanelGroup,ResizablePanel,ResizableHandle} from './shadcn/resizable';
import {createRef,useEffect,useState,type RefObject} from 'react';
import type {PanelImperativeHandle} from 'react-resizable-panels';
type Panels={commands:RefObject<PanelImperativeHandle|null>;inspector:RefObject<PanelImperativeHandle|null>;source:RefObject<PanelImperativeHandle|null>};
const toggle=(ref:RefObject<PanelImperativeHandle|null>)=>{const p=ref.current;if(p)p.isCollapsed()?p.expand():p.collapse()};
// Stock resizable handle, styled with workspace tokens and a larger invisible resting gap.
function WorkspaceDivider({id}:{id:string}){return <ResizableHandle id={id} className="w-2 bg-muted hover:bg-border focus-visible:ring-2 dark:bg-background dark:hover:bg-border aria-[orientation=horizontal]:h-2"/>}


export function WorkspaceShell({onVisibleOnly,onSourceTab,panels}:{onVisibleOnly:(visible:boolean)=>void;onSourceTab:(graph:boolean)=>void;panels:Panels}){
 const [mobile,setMobile]=useState(()=>matchMedia('(max-width:720px)').matches);
 useEffect(()=>{const m=matchMedia('(max-width:720px)');const change=()=>setMobile(m.matches);m.addEventListener('change',change);return()=>m.removeEventListener('change',change)},[]);
 return <>
  <header className="flex min-w-0 flex-wrap items-center md:flex-nowrap md:overflow-x-auto gap-1.5 bg-muted px-3 py-2 dark:bg-background">
   <h1 className="mr-2 shrink-0 text-sm font-semibold max-sm:hidden">Viewport Compute Lab</h1>
   <NativeSelect id="representation" aria-label="Active representation" size="sm" className="w-36 shrink-0"><NativeSelectOption value="">Model</NativeSelectOption></NativeSelect>
   <Button id="run" size="sm">Run</Button>
   <Button variant="ghost" size="sm" id="undo">Undo</Button><Button variant="ghost" size="sm" id="redo">Redo</Button>
   <Separator orientation="vertical" className="mx-1 h-5 max-sm:hidden"/>
   <Button variant="outline" size="sm" id="new" aria-label="New project">New<span className="hidden sm:inline"> project</span></Button><Button variant="outline" size="sm" id="open" aria-label="Open project">Open<span className="hidden sm:inline"> project</span></Button><Button variant="outline" size="sm" id="save" aria-label="Save project">Save<span className="hidden sm:inline"> project</span></Button><Button variant="outline" size="sm" id="export" aria-label="Export project">Export<span className="hidden sm:inline"> project</span></Button><Button size="sm" id="publish">Publish</Button>
   <Button variant="outline" size="sm" id="reference-rhino">Reference 3DM</Button><Button variant="outline" size="sm" id="refresh-rhino">Refresh 3DM</Button><Button variant="outline" size="sm" id="import-rhino">Import 3DM selection</Button><Button variant="outline" size="sm" id="import-rhino-proxy">Import proxies</Button><Button variant="outline" size="sm" id="export-rhino">Export 3DM native</Button><Button variant="outline" size="sm" id="export-rhino-mesh">Export 3DM + mesh</Button><span className="grow max-sm:hidden"/>
   <Button variant="ghost" size="sm" id="zoom" title="Frame selection or fit visible geometry (F)">Zoom</Button>
   <Button variant="ghost" size="sm" id="focus-mode" aria-pressed="false" title="Edit upstream construction (E)" className="aria-pressed:bg-secondary aria-pressed:ring-1 aria-pressed:ring-border">Edit</Button>
   <Button variant="ghost" size="sm" id="isolate-mode" aria-pressed="false" title="Isolate selection (I)" className="aria-pressed:bg-secondary aria-pressed:ring-1 aria-pressed:ring-border">Isolate</Button>
   <Button variant="outline" size="sm" id="source-toggle" onClick={()=>toggle(panels.source)}>Source</Button><Button variant="outline" size="sm" id="command" onClick={()=>toggle(panels.commands)}>Commands</Button><Button variant="outline" size="sm" id="inspector-toggle" onClick={()=>toggle(panels.inspector)}>Inspector</Button>
  </header>
  <ResizablePanelGroup id="stage" className="bg-muted px-2 pb-2 dark:bg-background" orientation={mobile?'vertical':'horizontal'}>
   <ResizablePanel id="commands-panel" panelRef={panels.commands} defaultSize={mobile?'0%':'230px'} minSize={mobile?'80px':'155px'} collapsible className="min-w-0 min-h-0">
   <section id="palette" className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-auto rounded-lg bg-card p-3">
    <h2 className="text-sm font-semibold">Commands</h2>
    <div className="flex gap-1"><Input id="filter" placeholder="Find command" aria-label="Find command"/><Button id="repeat-command" variant="outline" size="sm" title="Repeat last command (R)" disabled>Repeat</Button></div>
    <div id="choices" className="grid gap-3"/>
   </section>
   </ResizablePanel>
   <WorkspaceDivider id="left-resize"/>
   <ResizablePanel id="scene-panel" defaultSize={mobile?'54%':'60%'} minSize={mobile?'150px':'200px'} className="min-h-0 min-w-0">
    <ResizablePanelGroup orientation="vertical" className="scene-column">
     <ResizablePanel id="view-panel" minSize="75px" defaultSize="65%" className="flex h-full min-h-0 flex-col">
    <div id="viewport" className="rounded-lg">
     <Badge variant="secondary" className="pointer-events-none absolute top-2 left-2 z-2">Perspective</Badge>
     <div id="pickbar" className="flex items-center gap-2 rounded-lg border bg-popover p-2 shadow-sm" hidden/>
     <div id="focus-bar" className="mode-bar rounded-lg border bg-popover p-2 shadow-sm" hidden>
      <div className="flex flex-wrap items-center gap-2"><strong id="focus-target" className="text-sm"/><span className="grow"/><Button variant="outline" size="sm" id="focus-selected">Edit selected</Button><Button variant="ghost" size="sm" id="focus-exit">Exit Edit (Esc)</Button></div>
      <div id="focus-info" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"><span className="flex items-center gap-1" title="Selected output"><span className="size-2 rounded-full bg-[var(--focus)]"/>Blue: selected</span><span className="flex items-center gap-1" title="Editable geometry handles and Inspector inputs"><span className="size-2 rounded-full bg-[var(--focus-editable)]"/>Orange: editable</span><span className="flex items-center gap-1" title="Non-editable derived upstream results"><span className="size-2 rounded-full bg-[var(--focus-derived)] opacity-60"/>Green: derived</span><span className="flex items-center gap-1" id="focus-context-legend" title="Outside known edit scope is not selectable"><span className="size-2 rounded-full bg-muted-foreground opacity-40"/>Gray: context</span><span id="focus-note"/></div>
     </div>
     <div id="isolation-bar" className="mode-bar flex items-center gap-2 rounded-lg border bg-popover p-2 shadow-sm" hidden><Badge variant="secondary">Isolation active</Badge><Button variant="ghost" size="sm" id="exit-isolate" title="Exit isolation (Esc)">Exit isolation</Button></div>
     <Badge variant="secondary" id="viewport-hint" className="pointer-events-none absolute bottom-2 left-2 z-2 max-w-[calc(100%-1rem)] whitespace-normal">Click a result to inspect it. Orbit with drag.</Badge>
    </div>
    <section id="review" className="rounded-lg bg-card p-4" hidden/>
    </ResizablePanel><WorkspaceDivider id="source-resize"/>
    <ResizablePanel id="source-panel" panelRef={panels.source} defaultSize={mobile?'0%':'35%'} minSize="85px" collapsible className="min-w-0 min-h-0">
    <div id="source" className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg bg-card">
     <div className="flex min-w-0 items-center gap-2 overflow-x-auto border-b p-2">
      <Tabs defaultValue="script" onValueChange={v=>onSourceTab(v==='graph')}><TabsList><TabsTrigger id="script-tab" value="script">Script</TabsTrigger><TabsTrigger id="graph-tab" value="graph">Graph</TabsTrigger></TabsList></Tabs>
      <NativeSelect id="file-select" aria-label="Source file" className="min-w-0 flex-1"/>
      <Button variant="outline" size="sm" id="download-file">Download file</Button>
     </div>
     <div id="code" aria-label="Project source"/>
     <div id="graph-panel" hidden>
      <div className="flex items-center gap-1.5 overflow-x-auto border-b p-2">
       <NativeSelect id="graph-scope" aria-label="Graph scope" size="sm" className="max-w-52"/>
       <Button variant="outline" size="icon-sm" id="graph-minus" aria-label="Zoom graph out">−</Button><Button variant="outline" size="icon-sm" id="graph-plus" aria-label="Zoom graph in">+</Button><Button variant="outline" size="sm" id="graph-fit">Fit</Button>
       <span id="graph-hint" className="min-w-0 flex-1 truncate text-xs text-muted-foreground"/>
       <Button size="sm" id="graph-apply" hidden>Apply wire</Button><Button variant="ghost" size="sm" id="graph-cancel" hidden>Cancel wire</Button>
      </div>
      <div id="graph-scroll" aria-label="Computational graph"/>
     </div>
    </div></ResizablePanel>
   </ResizablePanelGroup></ResizablePanel>
   <WorkspaceDivider id="right-resize"/>
   <ResizablePanel id="inspector-panel" panelRef={panels.inspector} defaultSize={mobile?'46%':'310px'} minSize={mobile?'95px':'200px'} collapsible className="min-h-0 min-w-0">
   <aside id="model-sidebar" className="h-full min-h-0 min-w-0"><ResizablePanelGroup orientation="vertical">
    <ResizablePanel id="explorer-panel" defaultSize={mobile?'56%':'36%'} minSize="75px" className="min-h-0"><div className="index flex h-full min-h-0 flex-col gap-2 overflow-hidden rounded-lg bg-card p-3">
     <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Explorer</h2><span className="flex items-center gap-2"><Checkbox id="visible-only" aria-label="Visible only" onCheckedChange={onVisibleOnly}/><Label htmlFor="visible-only">Visible only</Label></span></div>
     <p id="explorer-mode-note" className="text-[11px] leading-tight text-muted-foreground">Calls and data · saved visibility</p><Input id="explorer-filter" placeholder="Find data or address" aria-label="Find data"/>
     <div id="entry-list" role="listbox" aria-multiselectable="true" className="grid min-h-0 flex-1 content-start gap-3 overflow-auto pr-0.5"/>
    </div></ResizablePanel><WorkspaceDivider id="explorer-resize"/>
    <ResizablePanel id="properties-panel" defaultSize="64%" minSize="100px" className="min-h-0"><div id="inspect" className="h-full space-y-3 overflow-auto rounded-lg bg-card p-3"/></ResizablePanel>
   </ResizablePanelGroup></aside></ResizablePanel>
  </ResizablePanelGroup>
  <footer className="flex min-w-0 items-center gap-2 bg-muted px-3 text-xs dark:bg-background text-muted-foreground"><span className="font-medium">Project</span><span id="status" role="status" className="truncate"/><span className="grow"/><span id="attached-folder" className="truncate" aria-label="Project folder">No folder</span></footer>
  <div id="sync-host" hidden/><div id="publish-host" hidden/>
 </>
}
export function mountWorkspace(root:HTMLElement,onVisibleOnly:(visible:boolean)=>void,onSourceTab:(graph:boolean)=>void){const panels:Panels={commands:createRef(),inspector:createRef(),source:createRef()};renderRegion(root,<WorkspaceShell panels={panels} onVisibleOnly={onVisibleOnly} onSourceTab={onSourceTab}/>);return panels}
export function showSyncDialog(host:HTMLElement):Promise<string>{
 return new Promise(resolve=>{
  let done=false;const finish=(value:string)=>{if(done)return;done=true;renderRegion(host,null);resolve(value)};
  renderRegion(host,<Dialog open onOpenChange={open=>{if(!open)finish('cancel')}}><DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Both sources changed</DialogTitle><DialogDescription>Choose which version to keep. App changes overwrite matching project files only; unrelated folder files are preserved.</DialogDescription></DialogHeader><DialogFooter><Button variant="ghost" onClick={()=>finish('cancel')}>Cancel</Button><Button variant="outline" onClick={()=>finish('pull')}>Pull folder changes</Button><Button onClick={()=>finish('push')}>Push app changes</Button></DialogFooter></DialogContent></Dialog>)
 })
}

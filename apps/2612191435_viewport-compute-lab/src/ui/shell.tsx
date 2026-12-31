import {PanelLeft,PanelRight,PanelBottom,Undo2,Redo2,Frame,SquareDashedMousePointer,Play,Save} from 'lucide-react';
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
// Stock resizable handle, styled with workspace tokens and a larger invisible resting gap.
function WorkspaceDivider({id}:{id:string}){return <ResizableHandle id={id} className="w-2 bg-muted hover:bg-border focus-visible:ring-2 dark:bg-background dark:hover:bg-border aria-[orientation=horizontal]:h-2"/>}


export function WorkspaceShell({onVisibleOnly,onExplorerTab,panels}:{onVisibleOnly:(visible:boolean)=>void;onExplorerTab:(graph:boolean)=>void;panels:Panels}){
 const [mobile,setMobile]=useState(()=>matchMedia('(max-width:720px)').matches);
 useEffect(()=>{const m=matchMedia('(max-width:720px)');const change=()=>setMobile(m.matches);m.addEventListener('change',change);return()=>m.removeEventListener('change',change)},[]);
 return <>
  <header className="flex min-w-0 flex-wrap items-center md:flex-nowrap md:overflow-x-auto gap-1 sm:gap-1.5 bg-muted px-2 sm:px-3 py-2 dark:bg-background">
   <h1 className="mr-2 shrink-0 text-sm font-semibold max-sm:hidden">Archbook Prototype 03</h1>
   <NativeSelect id="representation" aria-label="Active representation" size="sm" className="w-36 max-sm:w-24 shrink-0"><NativeSelectOption value="">Model</NativeSelectOption></NativeSelect>
   <Button id="run" size="sm" aria-label="Run" className="max-sm:w-7 max-sm:px-0"><Play className="sm:hidden"/><span className="hidden sm:inline">Run</span></Button>
   <Button variant="ghost" size="icon-sm" id="undo" aria-label="Undo"><Undo2/></Button><Button variant="ghost" size="icon-sm" id="redo" aria-label="Redo"><Redo2/></Button>
   <Button variant="outline" size="sm" id="save" aria-label="Save project" className="max-sm:w-7 max-sm:px-0"><Save className="sm:hidden"/><span className="hidden sm:inline">Save</span></Button><span className="grow"/>
   <Button variant="ghost" size="icon-sm" id="zoom" aria-label="Zoom" title="Frame selection or fit visible geometry (F)"><Frame/></Button>
   <Button variant="ghost" size="icon-sm" id="show-inputs" aria-label="Show inputs" title="Show inputs (Tab)"><SquareDashedMousePointer/></Button>
   <Separator orientation="vertical" className="mx-1 h-5 max-sm:hidden"/>
   <Button variant="outline" size="icon-sm" id="command" aria-label="Commands"><PanelLeft/></Button><Button variant="outline" size="icon-sm" id="source-toggle" aria-label="Source"><PanelBottom/></Button><Button variant="outline" size="icon-sm" id="inspector-toggle" aria-label="Inspector"><PanelRight/></Button>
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
     <Badge variant="secondary" id="viewport-hint" className="pointer-events-none absolute bottom-2 left-2 z-2 max-w-[calc(100%-1rem)] whitespace-normal">Click a result to inspect it. Orbit with drag.</Badge>
    </div>
    <section id="review" className="rounded-lg bg-card p-4" hidden/>
    </ResizablePanel><WorkspaceDivider id="source-resize"/>
    <ResizablePanel id="source-panel" panelRef={panels.source} defaultSize={mobile?'0%':'35%'} minSize="85px" collapsible className="min-w-0 min-h-0">
    <div id="source" className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg bg-card">
     <div className="flex min-w-0 items-center gap-2 overflow-x-auto border-b p-2">
      <Button id="script-tab" variant="ghost" size="sm">Script</Button>
      <NativeSelect id="file-select" aria-label="Source file" className="min-w-0 flex-1"/>
      <Button variant="outline" size="sm" id="download-file">Download file</Button>
     </div>
     <div id="code" aria-label="Project source"/>

    </div></ResizablePanel>
   </ResizablePanelGroup></ResizablePanel>
   <WorkspaceDivider id="right-resize"/>
   <ResizablePanel id="inspector-panel" panelRef={panels.inspector} defaultSize={mobile?'46%':'310px'} minSize={mobile?'95px':'200px'} collapsible className="min-h-0 min-w-0">
   <aside id="model-sidebar" className="h-full min-h-0 min-w-0"><ResizablePanelGroup orientation="vertical">
    <ResizablePanel id="explorer-panel" defaultSize={mobile?'56%':'48%'} minSize="75px" className="min-h-0"><div className="index flex h-full min-h-0 flex-col gap-2 overflow-hidden rounded-lg bg-card p-3">
     <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Explorer</h2><span className="flex items-center gap-2"><Checkbox id="visible-only" aria-label="Visible only" onCheckedChange={onVisibleOnly}/><Label htmlFor="visible-only">Visible only</Label></span></div>
     <div className="flex items-center gap-1">
      <Tabs defaultValue="list" onValueChange={v=>onExplorerTab(v==='graph')}><TabsList><TabsTrigger id="list-tab" value="list">List</TabsTrigger><TabsTrigger id="graph-tab" value="graph">Graph</TabsTrigger></TabsList></Tabs>
      <Button variant="outline" size="sm" id="related" aria-pressed="false">Related</Button>
     </div>
     <div className="flex min-w-0 items-center gap-1">
      <Input id="explorer-filter" className="min-w-0 flex-1" placeholder="Find" aria-label="Find data"/>
      <NativeSelect id="graph-scope" aria-label="Graph scope" size="sm" className="max-w-36"/>
     </div>
     <p id="explorer-mode-note" className="sr-only">Calls and data · saved visibility</p>
     <div id="graph-panel" hidden>
      <div className="flex items-center gap-1 overflow-x-auto border-b pb-1">
       <Button variant="outline" size="icon-sm" id="graph-minus" aria-label="Zoom graph out">−</Button><Button variant="outline" size="icon-sm" id="graph-plus" aria-label="Zoom graph in">+</Button><Button variant="outline" size="sm" id="graph-fit">Fit</Button>
       <span id="graph-hint" className="min-w-0 flex-1 truncate text-xs text-muted-foreground"/>
       <Button variant="ghost" size="sm" id="graph-cancel" hidden>Cancel wire</Button>
      </div>
      <div id="graph-scroll" aria-label="Computational graph"/>
     </div>
     <div id="entry-list" role="listbox" aria-multiselectable="true" className="grid min-h-0 flex-1 content-start gap-3 overflow-auto pr-0.5"/>
    </div></ResizablePanel><WorkspaceDivider id="explorer-resize"/>
    <ResizablePanel id="properties-panel" defaultSize="52%" minSize="100px" className="min-h-0"><div id="inspect" className="h-full space-y-3 overflow-auto rounded-lg bg-card p-3"/></ResizablePanel>
   </ResizablePanelGroup></aside></ResizablePanel>
  </ResizablePanelGroup>
  <footer className="flex min-w-0 items-center gap-2 bg-muted px-3 text-xs dark:bg-background text-muted-foreground"><span className="font-medium">Project</span><span id="status" role="status" className="truncate"/><span className="grow"/><span id="attached-folder" className="truncate" aria-label="Project folder">No folder</span></footer>
  <div id="sync-host" hidden/><div id="publish-host" hidden/>
 </>
}
export function mountWorkspace(root:HTMLElement,onVisibleOnly:(visible:boolean)=>void,onExplorerTab:(graph:boolean)=>void){const panels:Panels={commands:createRef(),inspector:createRef(),source:createRef()};renderRegion(root,<WorkspaceShell panels={panels} onVisibleOnly={onVisibleOnly} onExplorerTab={onExplorerTab}/>);return panels}
export function showSyncDialog(host:HTMLElement):Promise<string>{
 return new Promise(resolve=>{
  let done=false;const finish=(value:string)=>{if(done)return;done=true;renderRegion(host,null);resolve(value)};
  renderRegion(host,<Dialog open onOpenChange={open=>{if(!open)finish('cancel')}}><DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Both sources changed</DialogTitle><DialogDescription>Choose which version to keep. App changes overwrite matching project files only; unrelated folder files are preserved.</DialogDescription></DialogHeader><DialogFooter><Button variant="ghost" onClick={()=>finish('cancel')}>Cancel</Button><Button variant="outline" onClick={()=>finish('pull')}>Pull folder changes</Button><Button onClick={()=>finish('push')}>Push app changes</Button></DialogFooter></DialogContent></Dialog>)
 })
}

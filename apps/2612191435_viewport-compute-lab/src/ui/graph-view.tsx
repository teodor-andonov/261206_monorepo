import {graphLayout,type GraphNode,type GraphInput,type PendingWire} from '../compute-graph';
import {compatibleValue,type DataReference} from '../data-references';
import type {Pick} from '../viewport';
import {Card} from './shadcn/card';
import {Button} from './shadcn/button';
import {Badge} from './shadcn/badge';
import {renderRegion} from './mount';
type Options={zoom:number;selection:Pick;selections:Pick[];addressFor:(p:Pick)=>string|undefined;selectedOutput?:DataReference;wire?:PendingWire;canEdit:boolean;roleFor:(name:string)=>string|undefined;onNode:(name:string)=>void;onOutput:(r:DataReference)=>void;onInput:(n:GraphNode,i:GraphInput)=>void};

export function renderGraph(host:HTMLElement,nodes:GraphNode[],options:Options){
 const layout=graphLayout(nodes),left=host.scrollLeft,top=host.scrollTop;
 renderRegion(host,<div className="graph-space" style={{width:layout.width*options.zoom,height:layout.height*options.zoom}}>
  <div className="graph-canvas" style={{width:layout.width,height:layout.height,transform:'scale('+options.zoom+')'}}>
   <svg className="graph-wires" width={layout.width} height={layout.height} aria-hidden="true">{layout.edges.map((e,i)=><path key={i} d={e.path} className={e.to===options.selection.name||e.from===options.selectedOutput?.expression?'active':''}/>)}</svg>
   {layout.nodes.map(n=>{const chosen=options.selections.find(p=>p.name===n.name);return <Card key={n.name} size="sm" className={'graph-node gap-0 py-0'+(chosen?' selected':'')} data-node={n.name} data-selected-ref={chosen?options.addressFor(chosen):undefined} data-focus-role={options.roleFor(n.name)} style={{left:n.x,top:n.y,width:layout.nodeWidth,height:n.height}}>
     <Button variant="ghost" className="graph-node-title h-[51px] w-full flex-col items-start justify-center gap-1 rounded-none border-b px-2" title={chosen?options.addressFor(chosen)??n.name:n.callee??'Named data'} aria-label={'Graph node '+n.name} disabled={options.roleFor(n.name)==='context'} onClick={()=>options.onNode(n.name)}><span className="flex w-full min-w-0 items-center gap-1"><strong className="min-w-0 flex-1 truncate text-left">{n.name}</strong>{n.partial&&<Badge variant="outline" className="graph-partial" title="Some source expressions are opaque or unresolved.">Partial</Badge>}</span><span className="max-w-full truncate text-xs text-muted-foreground">{n.callee?n.callee+'() · '+n.kind:n.kind+(n.partial?' · expression':'')}</span></Button>
     {n.inputs.map(i=>{const canWire=options.canEdit&&i.editable&&!!options.selectedOutput&&compatibleValue(options.selectedOutput.value,i.port?.accept)&&options.selectedOutput.pick.name!==n.name,pending=options.wire?.to===n.name&&options.wire.index===i.index;return <Button key={i.index} size="xs" variant={pending||canWire?'secondary':'ghost'} className={'graph-port graph-input h-[25px] w-full min-w-0 justify-start rounded-none px-2'+(canWire?' wireable':'')+(i.partial?' partial':'')+(pending?' pending':'')} data-input={i.index} title={i.text+(i.editable?'':' (read-only in graph)')} aria-label={n.name+' input '+i.label} disabled={options.roleFor(n.name)==='context'} onClick={()=>options.onInput(n,i)}><span className="max-w-[48%] truncate text-muted-foreground">{i.label}</span><code className="min-w-0 flex-1 truncate text-left">{i.partial?'?(expression)':i.text}</code></Button>})}
     {n.outputs.map(output=>{const pending=options.selectedOutput?.pick.name===output.pick.name;return <Button key={output.expression} size="xs" variant={pending?'secondary':'ghost'} className={'graph-port graph-output h-[25px] w-full min-w-0 justify-start rounded-none border-t px-2'+(pending?' pending':'')} title={output.expression} aria-label={'Graph output '+output.expression} disabled={options.roleFor(n.name)==='context'} onClick={()=>options.onOutput(output)}><code className="min-w-0 flex-1 truncate text-left">{output.expression===n.name?'Output: '+n.name:output.expression}</code><span className="shrink-0 text-muted-foreground">{output.value.kind}</span></Button>})}
   </Card>})}
  </div>
 </div>);host.scrollLeft=left;host.scrollTop=top;return layout;
}

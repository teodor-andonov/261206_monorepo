import {graphLayout,type GraphNode,type GraphInput} from '../compute-graph';
import {compatibleValue,type DataReference} from '../data-references';
import type {Pick} from '../viewport';
import {CommandIcon} from './command-icons';
import {Card} from './shadcn/card';
import {Button} from './shadcn/button';
import {Badge} from './shadcn/badge';
import {renderRegion} from './mount';
type Options={picking:boolean;zoom:number;selection:Pick;selections:Pick[];addressFor:(p:Pick)=>string|undefined;exactOutput:(p:Pick)=>DataReference|undefined;selectedOutput?:DataReference;canEdit:boolean;roleFor:(name:string)=>string|undefined;onNode:(name:string)=>void;onOutput:(r:DataReference)=>void;onInput:(n:GraphNode,i:GraphInput)=>void};

export function renderGraph(host:HTMLElement,nodes:GraphNode[],options:Options){
 const layout=graphLayout(nodes,options.selection.name,options.selectedOutput,options.picking),left=host.scrollLeft,top=host.scrollTop;
 renderRegion(host,<div className="graph-space" style={{width:layout.width*options.zoom,height:layout.height*options.zoom}}>
  <div className="graph-canvas" style={{width:layout.width,height:layout.height,transform:'scale('+options.zoom+')'}}>
   <svg className="graph-wires" width={layout.width} height={layout.height} aria-hidden="true">{layout.edges.map((e,i)=>{
    const active=e.to===options.selection.name||e.owner===options.selection.name;
    return <g key={i}><path d={e.path} className={active?'active':''}/>
     {active&&e.from!==e.owner&&<text x={e.x} y={e.y} textAnchor="middle" className="graph-label">{e.from.length>28?e.from.slice(0,25)+'…':e.from}</text>}
    </g>
   })}</svg>
   {layout.nodes.map(n=>{const chosen=options.selections.find(p=>p.name===n.name);return <Card key={n.name} size="sm" className={'graph-node gap-0 py-0'+(chosen?' selected':'')} data-node={n.name} data-selected-ref={chosen?options.addressFor(chosen):undefined} data-focus-role={options.roleFor(n.name)} style={{left:n.x,top:n.y,width:n.width,height:n.height}}>
     <Button variant="ghost" className="graph-node-title h-[32px] w-full justify-start gap-1 rounded-none px-2" title={chosen?options.addressFor(chosen)??n.name:n.callee??'Named data'} aria-label={'Graph node '+n.name} onClick={()=>options.onNode(n.name)}><CommandIcon command={n.command} callee={n.callee}/><span className="min-w-0 truncate">{n.name}</span>{n.partial&&<Badge variant="outline" className="graph-partial" title="Some source expressions are opaque or unresolved.">Partial</Badge>}</Button>
     {n.visibleInputs.map(i=>{const canWire=options.canEdit&&i.editable&&!!options.selectedOutput&&compatibleValue(options.selectedOutput.value,i.port?.accept)&&options.selectedOutput.pick.name!==n.name;return <Button key={i.index} size="xs" variant={canWire?'secondary':'ghost'} className={'graph-port graph-input h-[25px] w-full min-w-0 justify-start rounded-none px-2'+(canWire?' wireable':'')+(i.partial?' partial':'')} data-input={i.index} title={i.text+(i.editable?'':' (read-only in graph)')} aria-label={n.name+' input '+i.label} onClick={()=>options.onInput(n,i)}><span className="max-w-[48%] truncate text-muted-foreground">{i.label}</span><code className="min-w-0 flex-1 truncate text-left">{i.partial?'?(expression)':i.text}</code></Button>})}
     {n.showOutput&&n.outputs.map(root=>{const output=chosen?.member&&!options.selections[1]?options.exactOutput(chosen)??root:root;const pending=options.selectedOutput?.pick.name===output.pick.name;return <Button key={output.expression} size="xs" variant={pending?'secondary':'ghost'} className={'graph-port graph-output h-[25px] w-full min-w-0 justify-start rounded-none border-t px-2'+(pending?' pending':'')} title={output.expression} aria-label={'Graph output '+output.expression} onClick={()=>options.onOutput(output)}><code className="min-w-0 flex-1 truncate text-left">{output.expression===n.name?'Output: '+n.name:output.expression}</code><span className="shrink-0 text-muted-foreground">{output.value.kind}</span></Button>})}
   </Card>})}
  </div>
 </div>);host.scrollLeft=left;host.scrollTop=top;return layout;
}

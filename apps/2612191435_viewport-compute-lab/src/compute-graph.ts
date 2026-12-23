import {definitions,type Argument} from './portable-source.ts';
import {dataReferences,type DataReference,compatibleValue} from './data-references.ts';
import type {Evaluation} from './portable-eval.ts';
import type {Port} from '../portable-project/core.ts';
import type {Pick} from './viewport.ts';

export type GraphInput={label:string;text:string;refs:DataReference[];index:number;port?:Port;editable:boolean;partial:boolean};
export type GraphNode={name:string;callee?:string;kind:string;inputs:GraphInput[];outputs:DataReference[];partial:boolean};
export function computeGraph(source:string,evaluation:Evaluation,scope='',selection?:Pick):GraphNode[]{
 const defs=definitions(source),index=dataReferences(evaluation.values),nodes:GraphNode[]=[];
 const resolveArg=(arg:Argument,port?:Port)=> {
  const names=arg.ref?[arg.ref]:arg.refs??(port?.kind==='references'&&Array.isArray(arg.literal)?arg.literal.filter((x):x is string=>typeof x==='string'):[]);
  const refs=names.flatMap(n=>{const ref=index.resolve(n);return ref?[ref]:[]});
  return {refs,partial:!arg.editable||names.length!==refs.length}
 };
 for(const [name,d] of defs){
  const root=index.resolve(name);if(!root)continue;
  const cmd=evaluation.commands.find(c=>c.name===d.command),args=d.callee?d.args:[d.value];
  const inputs:GraphInput[]=args.map((arg,i)=>{
   const port=cmd?.ports[i],{refs,partial}=resolveArg(arg,port);
   return {label:port?.label??(d.callee?'Input '+(i+1):'Value'),text:arg.text,refs,index:i,port,editable:!!port&&port.kind==='reference'&&arg.editable&&!!arg.ref&&!!index.resolve(arg.ref),partial};
  });
  // Literal data does not need a redundant input row.
  if(!d.callee&&d.value.literal!==undefined&&!inputs[0]?.refs.length)inputs.length=0;
  const outputs=[root,...(root.value.members??[]).slice(0,4).flatMap(m=>{const r=index.pick({name,member:JSON.stringify([m.id])});return r?[r]:[]})];
  if(selection?.name===name){const selected=index.pick(selection);if(selected&&!outputs.includes(selected))outputs.push(selected)}
  nodes.push({name,callee:d.callee,kind:root.value.kind,inputs,outputs,partial:inputs.some(p=>p.partial)});
 }
 const byName=new Map(nodes.map(n=>[n.name,n]));
 for(const n of nodes)for(const input of n.inputs)for(const ref of input.refs){const owner=byName.get(ref.pick.name);if(owner&&!owner.outputs.includes(ref))owner.outputs.push(ref)}
 if(!scope)return nodes;
 const requested=new Set(evaluation.groups[scope]??[]);
 for(const n of nodes.filter(n=>requested.has(n.name)))for(const input of n.inputs)for(const ref of input.refs)requested.add(ref.pick.name);
 return nodes.filter(n=>requested.has(n.name))
}
const WIDTH=250,ROW=25,HEADER=51,GAP=80;
export type Placed=GraphNode&{x:number;y:number;height:number};
export function graphLayout(nodes:GraphNode[]){
 const byName=new Map(nodes.map(n=>[n.name,n])),depths=new Map<string,number>();
 function depth(name:string,visiting=new Set<string>()):number{
  if(depths.has(name))return depths.get(name)!;if(visiting.has(name))return 0;
  const n=byName.get(name);if(!n)return 0;const next=new Set(visiting);next.add(name);
  const parents=n.inputs.flatMap(i=>i.refs.map(r=>r.pick.name)).filter(p=>p!==name&&byName.has(p));
  const d=parents.length?Math.max(...parents.map(p=>depth(p,next)))+1:0;depths.set(name,d);return d
 }
 const y=new Map<number,number>(),placed:Placed[]=nodes.map(n=>{const d=depth(n.name),top=y.get(d)??14,height=HEADER+ROW*(n.inputs.length+n.outputs.length)+16;y.set(d,top+height+20);return {...n,x:14+d*(WIDTH+GAP),y:top,height}});
 const map=new Map(placed.map(n=>[n.name,n]));
 const edges=placed.flatMap(n=>n.inputs.flatMap((input,i)=>input.refs.flatMap(ref=>{
  const owner=map.get(ref.pick.name);if(!owner||owner.name===n.name)return [];
  const out=owner.outputs.findIndex(r=>r.expression===ref.expression);if(out<0)return [];
  const x1=owner.x+WIDTH,y1=owner.y+HEADER+ROW*(owner.inputs.length+out)+ROW/2,x2=n.x,y2=n.y+HEADER+ROW*i+ROW/2;
  const mid=(x1+x2)/2;return [{from:ref.expression,to:n.name,index:input.index,path:'M '+x1+' '+y1+' C '+mid+' '+y1+', '+mid+' '+y2+', '+x2+' '+y2}]
 })));
 return {nodes:placed,edges,width:Math.max(300,...placed.map(n=>n.x+WIDTH+16)),height:Math.max(100,...placed.map(n=>n.y+n.height+16)),nodeWidth:WIDTH}
}
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;x.className=cls;return x};
export type PendingWire={from:DataReference;to:string;index:number};
export function renderGraph(host:HTMLElement,nodes:GraphNode[],options:{zoom:number;selection:Pick;selectedOutput?:DataReference;wire?:PendingWire;canEdit:boolean;onNode:(name:string)=>void;onOutput:(r:DataReference)=>void;onInput:(n:GraphNode,i:GraphInput)=>void}){
 const layout=graphLayout(nodes),left=host.scrollLeft,top=host.scrollTop;host.replaceChildren();
 const space=el('div','','graph-space');space.style.width=layout.width*options.zoom+'px';space.style.height=layout.height*options.zoom+'px';
 const canvas=el('div','','graph-canvas');canvas.style.width=layout.width+'px';canvas.style.height=layout.height+'px';canvas.style.transform='scale('+options.zoom+')';space.append(canvas);host.append(space);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','graph-wires');svg.setAttribute('width',String(layout.width));svg.setAttribute('height',String(layout.height));
 for(const edge of layout.edges){const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',edge.path);path.setAttribute('class',edge.to===options.selection.name||edge.from===options.selectedOutput?.expression?'active':'');svg.append(path)}
 canvas.append(svg);
 for(const n of layout.nodes){
  const node=el('article','','graph-node');node.dataset.node=n.name;node.classList.toggle('selected',n.name===options.selection.name);node.style.left=n.x+'px';node.style.top=n.y+'px';node.style.width=layout.nodeWidth+'px';node.style.height=n.height+'px';
  const header=el('button','','graph-node-title');header.title=n.callee??'Named data';header.setAttribute('aria-label','Graph node '+n.name);header.onclick=()=>options.onNode(n.name);header.append(el('strong',n.name),el('span',n.callee?n.callee+'() · '+n.kind:n.kind+(n.partial?' · expression':'')));node.append(header);
  if(n.partial){const flag=el('span','Partial','graph-partial');flag.title='Some source expressions are opaque or have unresolved references.';node.append(flag)}
  for(const i of n.inputs){const button=el('button','','graph-port graph-input');button.dataset.input=String(i.index);button.title=i.text+(i.editable?'':' (read-only in graph)');button.setAttribute('aria-label',n.name+' input '+i.label);const canWire=options.canEdit&&i.editable&&!!options.selectedOutput&&compatibleValue(options.selectedOutput.value,i.port?.accept)&&options.selectedOutput.pick.name!==n.name;button.classList.toggle('wireable',canWire);button.classList.toggle('partial',i.partial);button.classList.toggle('pending',options.wire?.to===n.name&&options.wire.index===i.index);button.onclick=()=>options.onInput(n,i);button.append(el('span',i.label),el('code',i.partial?'?(expression)':i.text));node.append(button)}
  for(const output of n.outputs){const button=el('button','','graph-port graph-output');button.title=output.expression;button.setAttribute('aria-label','Graph output '+output.expression);button.classList.toggle('pending',options.selectedOutput?.expression===output.expression);button.onclick=()=>options.onOutput(output);button.append(el('code',output.expression===n.name?'Output: '+n.name:output.expression),el('span',output.value.kind));node.append(button)}
  canvas.append(node)
 }
 host.scrollLeft=left;host.scrollTop=top;return layout
}

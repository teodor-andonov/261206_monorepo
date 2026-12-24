import {definitions,type Argument} from './portable-source.ts';
import {dataReferences,type DataReference,compatibleValue} from './data-references.ts';
import type {Evaluation} from './publication-model.ts';
import type {Port} from './core.ts';
import type {Pick} from './occurrence.ts';

export type GraphInput={label:string;text:string;refs:DataReference[];index:number;port?:Port;editable:boolean;partial:boolean};
export type GraphNode={name:string;callee?:string;kind:string;inputs:GraphInput[];outputs:DataReference[];partial:boolean};
const graphCache=new WeakMap<Evaluation,{source:string;nodes:GraphNode[]}>();
export function computeGraph(source:string,evaluation:Evaluation,scope='',selection?:Pick):GraphNode[]{
 let cached=graphCache.get(evaluation);if(!cached||cached.source!==source){cached={source,nodes:buildGraph(source,evaluation)};graphCache.set(evaluation,cached)}const nodes=cached.nodes;
 if(!scope)return nodes;
 const requested=new Set(evaluation.groups[scope]??[]);
 for(const n of nodes.filter(n=>requested.has(n.name)))for(const input of n.inputs)for(const ref of input.refs)requested.add(ref.pick.name);
 return nodes.filter(n=>requested.has(n.name))
}
function buildGraph(source:string,evaluation:Evaluation):GraphNode[]{
 const defs=definitions(source),index=dataReferences(evaluation.values),nodes:GraphNode[]=[];
 const resolveArg=(arg:Argument,port?:Port):{refs:DataReference[];partial:boolean}=> {
  if(arg.call&&!arg.ref){const cmd=evaluation.commands.find(c=>c.name===arg.call!.command);if(cmd){const children=arg.call.args.map((child,i)=>resolveArg(child,cmd.ports[i]));return {refs:[...new Map(children.flatMap(c=>c.refs).map(r=>[r.expression,r])).values()],partial:children.some(c=>c.partial)}}}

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
  const outputs=[root];
  nodes.push({name,callee:d.callee,kind:root.value.kind,inputs,outputs,partial:inputs.some(p=>p.partial)});
 }
 return nodes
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
  const out=0;
  const x1=owner.x+WIDTH,y1=owner.y+HEADER+ROW*(owner.inputs.length+out)+ROW/2,x2=n.x,y2=n.y+HEADER+ROW*i+ROW/2;
  const mid=(x1+x2)/2;return [{from:ref.expression,to:n.name,index:input.index,path:'M '+x1+' '+y1+' C '+mid+' '+y1+', '+mid+' '+y2+', '+x2+' '+y2}]
 })));
 return {nodes:placed,edges,width:Math.max(300,...placed.map(n=>n.x+WIDTH+16)),height:Math.max(100,...placed.map(n=>n.y+n.height+16)),nodeWidth:WIDTH}
}
export type PendingWire={from:DataReference;to:string;index:number};

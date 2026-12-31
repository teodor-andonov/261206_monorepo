import {definitions,type Argument} from './portable-source.ts';
import {dataReferences,type DataReference,compatibleValue} from './data-references.ts';
import type {Evaluation} from './publication-model.ts';
import type {Command,Port} from './core.ts';
import type {Pick} from './occurrence.ts';

export type GraphInput={label:string;text:string;refs:DataReference[];index:number;port?:Port;editable:boolean;partial:boolean};
export type GraphNode={name:string;command?:Command;callee?:string;kind:string;inputs:GraphInput[];outputs:DataReference[];partial:boolean};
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
  nodes.push({name,command:cmd,callee:d.callee,kind:root.value.kind,inputs,outputs,partial:inputs.some(p=>p.partial)});
 }
 const bound=new Set(nodes.map(n=>n.name));
 for(const [name,value] of Object.entries(evaluation.values)){
  const root=index.resolve(name);
  if(root&&!bound.has(name))nodes.push({name,kind:value.kind,inputs:[],outputs:[root],partial:true})
 }
 return nodes
}
const WIDTH=230,ROW=25,HEADER=36,GAP=48;
export type Placed=GraphNode&{x:number;y:number;height:number};
export function graphLayout(nodes:GraphNode[]){
 const byName=new Map(nodes.map(n=>[n.name,n])),depths=new Map<string,number>();
 function depth(name:string,visiting=new Set<string>()):number{
  if(depths.has(name))return depths.get(name)!;if(visiting.has(name))return 0;
  const n=byName.get(name);if(!n)return 0;const next=new Set(visiting);next.add(name);
  const parents=n.inputs.flatMap(i=>i.refs.map(r=>r.pick.name)).filter(p=>p!==name&&byName.has(p));
  const d=parents.length?Math.max(...parents.map(p=>depth(p,next)))+1:0;depths.set(name,d);return d
 }
 // Stable layered ordering. Sweep by the mean position of adjacent calls,
 // with source order as the tie breaker. Members never become graph nodes.
 const layers:GraphNode[][]=[],parents=new Map<string,string[]>(),children=new Map<string,string[]>();
 for(const n of nodes){
  (layers[depth(n.name)]??=[]).push(n);
  const inputs=[...new Set(n.inputs.flatMap(i=>i.refs.map(r=>r.pick.name)).filter(name=>byName.has(name)))];
  parents.set(n.name,inputs);
  for(const name of inputs){if(!children.has(name))children.set(name,[]);children.get(name)!.push(n.name)}
 }
 const order=new Map<string,number>();
 function index(layer:GraphNode[]){layer.forEach((n,i)=>order.set(n.name,(i+.5)/layer.length))}
 layers.forEach(index);
 function sweep(rows:GraphNode[][],neighbors:Map<string,string[]>){
  for(const row of rows){
   const score=new Map(row.map(n=>{
    const links=neighbors.get(n.name)??[];
    return [n.name,links.length?links.reduce((sum,name)=>sum+order.get(name)!,0)/links.length:order.get(n.name)!]
   }));
   row.sort((a,b)=>score.get(a.name)!-score.get(b.name)!);index(row)
  }
 }
 sweep(layers,parents);sweep([...layers].reverse(),children);sweep(layers,parents);
 const widest=Math.max(0,...layers.map(row=>row.length)),placed:Placed[]=[];
 let top=16;
 for(const row of layers){
  let tallest=0;
  row.forEach((n,i)=>{
   const height=HEADER+ROW*(n.inputs.length+n.outputs.length)+4;
   placed.push({...n,x:14+(i+(widest-row.length)/2)*(WIDTH+24),y:top,height});tallest=Math.max(tallest,height)
  });
  top+=tallest+GAP
 }
 const map=new Map(placed.map(n=>[n.name,n]));
 const edges=placed.flatMap(n=>n.inputs.flatMap((input,i)=>input.refs.flatMap(ref=>{
  const owner=map.get(ref.pick.name);if(!owner||owner.name===n.name)return [];
  const x1=owner.x+WIDTH/2,y1=owner.y+owner.height,x2=n.x+WIDTH*(i+1)/(n.inputs.length+1),y2=n.y;
  const mid=(y1+y2)/2;
  return [{owner:owner.name,from:ref.expression,to:n.name,index:input.index,x:x2,y:y2-8,path:'M '+x1+' '+y1+' C '+x1+' '+mid+', '+x2+' '+mid+', '+x2+' '+y2}]
 })));
 return {nodes:placed,edges,width:Math.max(300,...placed.map(n=>n.x+WIDTH+16)),height:Math.max(100,...placed.map(n=>n.y+n.height+16)),nodeWidth:WIDTH}
}

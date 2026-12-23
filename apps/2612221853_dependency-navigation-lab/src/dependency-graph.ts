import ts from 'typescript';
import {definitions} from './portable-source.ts';
import type {Evaluation} from './portable-eval.ts';

export type Node={name:string;inputs:string[];consumers:string[];depth:number|null;incomplete:boolean};
export type Graph={nodes:Map<string,Node>;order:string[];maxDepth:number};
// Only inspect syntactically explicit mentions; do not execute or infer dynamic data flow.
function explicitMentions(text:string,names:Map<string,Node>){
 const file=ts.createSourceFile('argument.ts','const v = ('+text+');',ts.ScriptTarget.Latest,true,ts.ScriptKind.TS),found=new Set<string>();
 const walk=(n:ts.Node)=>{
  if(ts.isFunctionLike(n))return;
  if(ts.isPropertyAccessExpression(n)){walk(n.expression);return}
  if(ts.isPropertyAssignment(n)){walk(n.initializer);return}
  if(ts.isCallExpression(n)){if(!ts.isIdentifier(n.expression))walk(n.expression);for(const a of n.arguments)walk(a);return}
  if(ts.isIdentifier(n)&&names.has(n.text))found.add(n.text);
  ts.forEachChild(n,walk);
 };
 const statement=file.statements[0];if(statement&&ts.isVariableStatement(statement)){const expr=statement.declarationList.declarations[0]?.initializer;if(expr)walk(expr)}
 return [...found];
}
export function dependencyGraph(source:string,evaluation:Evaluation):Graph {
 const authored=definitions(source),nodes=new Map<string,Node>();
 for(const name of Object.keys(evaluation.values))nodes.set(name,{name,inputs:[],consumers:[],depth:null,incomplete:false});
 for(const node of nodes.values()){
  const def=authored.get(node.name);if(!def){node.incomplete=true;continue}
  const args=def.command?def.args:[def.value];
  for(const a of args){
   const refs=a.ref?[a.ref]:a.refs??(!a.editable?explicitMentions(a.text,nodes):[]);
   for(const ref of refs){if(nodes.has(ref)){if(!node.inputs.includes(ref))node.inputs.push(ref)}else node.incomplete=true}
   if(!a.editable)node.incomplete=true;
  }
  // Named string references are an explicit part of these representation commands.
  if(def.command==='view'||def.command==='studyView'||def.command==='viewPlacement'){
   const arg=def.args[0]?.literal;
   for(const ref of typeof arg==='string'?[arg]:Array.isArray(arg)?arg:[])if(typeof ref==='string'){
    if(nodes.has(ref)){if(!node.inputs.includes(ref))node.inputs.push(ref)}else node.incomplete=true;
   }
  }
  if(def.command==='page'){
   const items=def.args[1]?.literal;
   if(Array.isArray(items))for(const item of items){if(item?.ref){if(nodes.has(item.ref)){if(!node.inputs.includes(item.ref))node.inputs.push(item.ref)}else node.incomplete=true}}
  }
  for(const ref of node.inputs)nodes.get(ref)!.consumers.push(node.name);
 }
 const remaining=new Set(nodes.keys()),order:string[]=[];
 while(remaining.size){
  const next=[...remaining].filter(n=>nodes.get(n)!.inputs.every(p=>!remaining.has(p)));
  if(!next.length){for(const n of remaining){nodes.get(n)!.incomplete=true;order.push(n)}break}
  for(const n of next){const node=nodes.get(n)!;node.depth=node.inputs.length?1+Math.max(...node.inputs.map(p=>nodes.get(p)!.depth!)):0;remaining.delete(n);order.push(n)}
 }
 order.sort((a,b)=>(nodes.get(a)!.depth??Infinity)-(nodes.get(b)!.depth??Infinity));
 return {nodes,order,maxDepth:Math.max(0,...[...nodes.values()].map(n=>n.depth??0))};
}
export function distances(graph:Graph,anchor:string,direction:'upstream'|'downstream'):Map<string,number>{
 const result=new Map<string,number>();if(!graph.nodes.has(anchor))return result;
 result.set(anchor,0);const queue=[anchor];
 for(let i=0;i<queue.length;i++){const n=queue[i],node=graph.nodes.get(n)!;for(const next of direction==='upstream'?node.inputs:node.consumers)if(!result.has(next)){result.set(next,result.get(n)!+1);queue.push(next)}}
 return result;
}
const colors=[0x4995d1,0x24a698,0x9ba83c,0xe1a448,0xe27e52,0xcf6383,0xa67cd8,0x7a91d6,0x5eb6c8];
export function depthColor(depth:number|null){return depth===null?0x909090:colors[depth%colors.length]}
export function colorHex(n:number){return '#'+n.toString(16).padStart(6,'0')}
export type Edge={from:string;to:string;lane:number};
export function graphEdges(graph:Graph,rows:string[]):{edges:Edge[];lanes:number}{
 const indices=new Map(rows.map((n,i)=>[n,i])),ends:number[]=[],edges:Edge[]=[];
 const candidates=rows.flatMap(to=>graph.nodes.get(to)!.inputs.filter(from=>indices.has(from)).map(from=>({from,to}))).sort((a,b)=>indices.get(a.from)!-indices.get(b.from)!||indices.get(a.to)!-indices.get(b.to)!);
 for(const {from,to} of candidates){const start=Math.min(indices.get(from)!,indices.get(to)!),end=Math.max(indices.get(from)!,indices.get(to)!);let lane=ends.findIndex(e=>e<start);if(lane<0)lane=ends.length;ends[lane]=end;edges.push({from,to,lane})}
 return {edges,lanes:ends.length};
}

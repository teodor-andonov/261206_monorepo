import test from 'node:test';
import assert from 'node:assert/strict';
import {dependencyGraph,distances,graphEdges} from '../src/dependency-graph.ts';
import type {Evaluation} from '../src/portable-eval.ts';
const value={kind:'number',properties:{value:1}};
const evaluation=(names:string[]):Evaluation=>({values:Object.fromEntries(names.map(n=>[n,value])),display:[],groups:{},commands:[]});
test('branching, merges, aliases, arrays and disconnected definitions have deterministic depth',()=>{
 const g=dependencyGraph('export const a=1;export const b=2;export const c=f(a,b);export const d=f(a);export const e=f([c,d]);export const alias=e;export const disconnected=7;',evaluation(['a','b','c','d','e','alias','disconnected']));
 assert.deepEqual(g.order,['a','b','disconnected','c','d','e','alias']);
 assert.equal(g.nodes.get('e')?.depth,2);assert.equal(g.nodes.get('alias')?.depth,3);
 assert.deepEqual([...distances(g,'e','upstream')],[['e',0],['c',1],['d',1],['a',2],['b',2]]);
 assert.equal(distances(g,'a','downstream').get('alias'),3);assert.equal(graphEdges(g,g.order).edges.length,6);
});
test('unsupported expressions and cycles are marked rather than fabricated',()=>{
 const g=dependencyGraph('export const a=f(b);export const b=f(a);export const c=some.expression;export const d=f(missing);',evaluation(['a','b','c','d']));
 assert.equal(g.nodes.get('a')?.depth,null);assert.equal(g.nodes.get('b')?.incomplete,true);assert.equal(g.nodes.get('c')?.incomplete,true);assert.equal(g.nodes.get('d')?.incomplete,true);assert.deepEqual(g.nodes.get('d')?.inputs,[]);
});

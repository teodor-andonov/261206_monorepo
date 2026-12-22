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

import {readFileSync} from 'node:fs';
import {evaluate} from '../src/portable-eval.ts';
import {traceModel} from '../src/trace-model.ts';
const files=Object.fromEntries(['core.ts','commands.ts','project.ts','run.ts'].map(n=>[n,readFileSync(new URL('../portable-project/'+n,import.meta.url),'utf8')]));
test('local façade trace follows explicit cell identity, guide IDs and shared producer',()=>{
 const model=evaluate(files),g=dependencyGraph(files['project.ts'],model),anchor={name:'assembly',member:JSON.stringify(['F/b0/b1/d0/d1','panel'])};
 const t=traceModel(model,g,anchor,'upstream');assert.equal(t.local?.producer,'modules');assert.equal(t.local?.cellId,'F/b0/b1/d0/d1');assert.deepEqual(t.local?.guideNames,['b0','b1','d0','d1']);assert(!t.distance.has('b8'));assert(!t.distance.has('framingParts'));assert(t.distance.has('facadeAttractor'));assert.deepEqual(t.limits.get('facadeGrid'),[['F/b0/b1/d0/d1']]);
 const down=traceModel(model,g,anchor,'downstream');assert(down.distance.has('facadeSchedule'));assert(down.distance.has('measurements'));assert(down.aggregate.has('glazedPanels'));
 const missing=traceModel(model,g,{name:'assembly',member:'["not-a-member"]'},'upstream');assert(missing.missing);assert.equal(missing.distance.size,0);
});


test('6,000 panel sample retains source identity and compact local trace',()=>{
 const source=readFileSync(new URL('../portable-project/stress.ts',import.meta.url),'utf8'),started=performance.now();const e=evaluate({...files,'project.ts':source});const evalMs=performance.now()-started;
 assert.equal(e.values.stressPanels.members?.length,6000);assert.equal(Object.keys(e.values).length,17);
 const g=dependencyGraph(source,e),anchor={name:'stressPanels',member:JSON.stringify(['F/b50/b51/d30/d31'])},t=traceModel(e,g,anchor,'upstream');
 assert.equal(t.local?.cellId,'F/b50/b51/d30/d31');assert(t.distance.has('attractor'));assert(t.distance.has('columnCount'));assert.deepEqual(t.limits.get('stressGrid'),[['F/b50/b51/d30/d31']]);
 console.log('Stress evaluation (Node, ms):',Math.round(evalMs),'definitions:',Object.keys(e.values).length,'members:',e.values.stressPanels.members?.length);
});

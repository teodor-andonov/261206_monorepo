import assert from 'node:assert/strict';
import {test} from 'node:test';
import {appendList,reorderList,listReferences,referenceList,draftReady} from '../src/command-session.ts';
test('ordered references preserve exact occurrence/reordering and repeats only when permitted',()=>{
 const a=['move1[1]','memberAt(assembly, ["A","panel"])!','rail'];
 assert.deepEqual(listReferences(referenceList(a)),a);
 assert.deepEqual(appendList(a,a[0]),a);assert.deepEqual(appendList(a,a[0],true),[...a,a[0]]);
 assert.deepEqual(reorderList(a,2,0),[a[2],a[0],a[1]]);assert.deepEqual(a,['move1[1]','memberAt(assembly, ["A","panel"])!','rail']);
 assert(!draftReady([{label:'Sections',kind:'objects',ordered:true,minItems:2}],['[rail]']));
 assert(draftReady([{label:'Sections',kind:'objects',ordered:true,minItems:2}],[referenceList(a)]));
});

import {assignmentPlan} from '../src/command-session.ts';
test('typed plans reserve scalar arguments, preserve ordered members and report unused picks',()=>{
 const curve={kind:'reference' as const,label:'Section',accept:['curve']};
 const refs=['move1[1]','vector1','move1[0]'];
 const accepts=(r:string,p:{accept?:string[]})=>!!p.accept?.includes(r==='vector1'?'vector':'curve');
 const loft=assignmentPlan([curve,curve],refs,accepts);
 assert.deepEqual(loft.args,['move1[1]','move1[0]']);assert.deepEqual(loft.unused,['vector1']);
 const move=assignmentPlan([{kind:'objects',label:'Objects',accept:['curve','vector']},{...curve,accept:['vector']}],refs,accepts);
 assert.deepEqual(move.args,['[move1[1], move1[0]]','vector1']);assert(move.rank>loft.rank);
 assert(assignmentPlan([curve,curve],[refs[0]],accepts).rank<loft.rank);
});
test('overlapping ports reassign earlier picks and distinguish forced inputs from ties',()=>{
 const port=(label:string,...accept:string[])=>({label,kind:'reference' as const,accept});
 const ports=[port('First','a','b'),port('Second','a','c'),port('Third','a','c')];
 const plan=assignmentPlan(ports,['a','b','c'],(r,p)=>p.accept!.includes(r));
 assert.deepEqual(plan.args,['b','a','c']);
 assert.deepEqual(plan.ambiguous,['Second','Third']);
 assert.equal(plan.rank,3);
});
test('list minima take priority over extra picks and lists retain selection order',()=>{
 const ports=[{kind:'objects' as const,label:'Rails',ordered:true,minItems:2},{kind:'objects' as const,label:'Sections',ordered:true,minItems:2}];
 const accepts=(r:string,p:{label:string})=>p.label==='Rails'||r.startsWith('s');
 const plan=assignmentPlan(ports,['s2','r3','s1','r2','r1'],accepts);
 assert.deepEqual(plan.args,['[r3, r2, r1]','[s2, s1]']);
 assert.deepEqual(plan.missing,[]);assert.deepEqual(plan.ambiguous,[]);
 const short=assignmentPlan(ports,['r3','s1','r1'],accepts);
 assert.deepEqual(short.missing,['Sections']);assert.equal(short.rank,1);
 const tied=assignmentPlan(ports,['d','c','b','a'],()=>true);
 assert.deepEqual(tied.args,['[d, c]','[b, a]']);
 assert.deepEqual(tied.ambiguous,['Rails','Sections']);
});
test('list extras can release a scalar slot for an otherwise unused pick',()=>{
 const plan=assignmentPlan([{kind:'reference',label:'One',accept:['a','b']},{kind:'objects',label:'Many',accept:['a','c']}],['a','b','c'],(r,p)=>p.accept!.includes(r));
 assert.deepEqual(plan.args,['b','[a, c]']);
 assert.deepEqual(plan.unused,[]);assert.deepEqual(plan.ambiguous,[]);assert.equal(plan.rank,3);
});

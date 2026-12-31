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

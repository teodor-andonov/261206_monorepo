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

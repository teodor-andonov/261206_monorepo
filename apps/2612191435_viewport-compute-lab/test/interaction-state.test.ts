import assert from 'node:assert/strict';
import {test} from 'node:test';
import {beginActivity,expandActivity,effectiveMode,escapeAction,canClearOnEmpty} from '../src/interaction-state.ts';
test('temporary scope expansion preserves original transaction and hierarchical Escape',()=>{
 const snapshot={selected:[{name:'move',member:'["0"]'}],isolated:['a','b'],pinned:'target',revealed:['guide'],camera:[1,2,3]};
 const draft=beginActivity('draft',snapshot);
 assert.equal(effectiveMode('edit',draft),'edit');
 const expanded=expandActivity(draft,'edit')!;
 assert.equal(effectiveMode('edit',expanded),'normal');assert.equal(expanded.before,snapshot);assert.equal(draft.expanded,false);
 assert.equal(escapeAction({reference:true,draft:true,drag:false,mode:'edit'}),'cancel-reference');
 assert.equal(escapeAction({reference:false,draft:true,drag:false,mode:'edit'}),'cancel-command');
 assert.equal(escapeAction({reference:false,draft:false,drag:false,mode:'edit'}),'clear-selection');
 assert.equal(escapeAction({reference:false,draft:false,drag:false,mode:'edit'}),'clear-selection');
 assert.equal(escapeAction({reference:false,draft:false,drag:true,mode:'edit'}),'cancel-drag');
 assert(canClearOnEmpty('edit',false));assert(!canClearOnEmpty('edit',true));assert(canClearOnEmpty('edit',false));
});

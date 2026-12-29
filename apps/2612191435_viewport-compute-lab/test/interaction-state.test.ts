import assert from 'node:assert/strict';
import {test} from 'node:test';
import {escapeAction} from '../src/interaction-state.ts';
test('Escape cancels the innermost activity before navigating back',()=>{
 const state={reference:true,draft:true,drag:false,exploring:true};
 assert.equal(escapeAction(state),'cancel-reference');
 state.reference=false;assert.equal(escapeAction(state),'cancel-command');
 state.draft=false;state.drag=true;assert.equal(escapeAction(state),'cancel-drag');
 state.drag=false;assert.equal(escapeAction(state),'back');
 state.exploring=false;assert.equal(escapeAction(state),'clear-selection');
});

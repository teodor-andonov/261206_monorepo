import test from 'node:test';
import assert from 'node:assert/strict';
import {actionEntry,designEntry,matchesQuery,matchesShortcut,commandTitle,type ActionCommand} from '../src/command-catalogue.ts';
test('catalogue action and design metadata retain separate invocation boundaries',()=>{
 const action:ActionCommand={name:'move',label:'Move panel',category:'App actions',icon:'Move',terms:'sidebar toggle',shortcut:{key:'m',label:'Ctrl+M',mod:true},controls:['panel-move'],enabled:()=>false,run:()=>{throw Error('metadata must not execute action')}};
 const gui=actionEntry(action),design=designEntry({name:'move',label:'Move',category:'Transform',icon:'Move',ports:[]},true);
 assert.equal(gui.id,'action:move');assert.equal(design.id,'move');assert.equal(gui.enabled,false);assert.equal(design.enabled,true);assert(matchesQuery(gui,'sidebar ctrl+m'));assert(!matchesQuery(design,'sidebar'));assert.equal(commandTitle(gui),'Move panel (Ctrl+M)');
 const event={key:'m',ctrlKey:true,metaKey:false,shiftKey:false,altKey:false,repeat:false};
 assert(matchesShortcut(action.shortcut!,event));assert(matchesShortcut(action.shortcut!,{...event,ctrlKey:false,metaKey:true}));assert(!matchesShortcut(action.shortcut!,{...event,shiftKey:true}));assert(!matchesShortcut(action.shortcut!,{...event,repeat:true}));assert(!matchesShortcut(action.shortcut!,{...event,altKey:true}));
});

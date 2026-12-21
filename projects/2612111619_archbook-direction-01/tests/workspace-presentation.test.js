import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultHeaderCommands, normalizeHeaderCommands, moveHeaderCommand } from '../src/core/header-commands.js';
import { createCommands } from '../src/core/commands.js';

test('header commands preserve ordered preferences and reject missing/contextual IDs', () => {
  const registry = createCommands();
  for (const id of ['project.open','project.create','model.rebuild']) registry.add({id,label:id,icon:[],execute(){}});
  registry.add({id:'selection.set',label:'Select',icon:[],execute(){},contextual:true});
  for (const id of ['panel.commands.popup','workspace.toolbar']) registry.add({id,label:id,icon:[],execute(){},toolbar:false});
  const commands=registry.list();
  assert.deepEqual(normalizeHeaderCommands(undefined,commands),defaultHeaderCommands);
  const ids=normalizeHeaderCommands(['model.rebuild','project.open','model.rebuild','selection.set','obsolete'],commands);
  assert.deepEqual(ids,['model.rebuild','project.open']);
  assert.deepEqual(moveHeaderCommand(ids,1,-1),['project.open','model.rebuild']);
  assert.deepEqual(normalizeHeaderCommands(JSON.parse(JSON.stringify(ids)),commands),ids);
  assert.deepEqual(normalizeHeaderCommands([],commands),[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,serialize,selectEntries,groupEntries,removeEntry,keys,values,link,emptyDocument,newEntry,applyTypeSchema,changeEntryType,typeOf,stamp,visibleProperties,entryPropertySlots} from './model.js';
import {sample} from './sample.js';

test('a round trip preserves flat links and typed properties',()=>{
  const doc=sample();
  doc.entries.find(e=>e.id==='fixture').properties.checked=false;
  const loaded=parse(serialize(doc));
  assert.deepEqual(loaded.entries,doc.entries);
  assert.deepEqual(parse(serialize(loaded)),loaded);
  assert.deepEqual(loaded.entries.find(e=>e.id==='compare').properties.stream,link('facade'));
  assert.equal(loaded.entries.find(e=>e.id==='fixture').properties.priority,1);
});
test('rejects duplicate IDs and non-property objects',()=>{
  const doc=sample();doc.entries.push(doc.entries[0]);
  assert.throws(()=>parse(serialize(doc)),/unique ID/);
  doc.entries.pop();doc.entries[0].properties.custom={other:true};
  assert.throws(()=>parse(serialize(doc)),/valid properties/);
});
test('Focus hides done and later; link filters and search use the same entries',()=>{
  const doc=sample();
  assert.deepEqual(selectEntries(doc,doc.views[0]).map(x=>x.id).sort(),['compare','fixture','question','sheet']);
  assert.deepEqual(selectEntries(doc,{filter:{project:['arch']},search:'walkthrough'}),[]);
  assert.equal(selectEntries(doc,{filter:{project:['arch']},search:'facade',sort:'priority'}).length,0);
  assert.equal(selectEntries(doc,{filter:{project:['arch']},search:'Façade'}).some(x=>x.id==='compare'),true);
});
test('grouping and filtering resolve links; numeric sort does not sort as text',()=>{
  const doc=sample(), map=new Map(doc.entries.map(e=>[e.id,e]));
  doc.entries.find(e=>e.id==='sheet').properties.priority=12;
  const entries=selectEntries(doc,{filter:{kind:['task'],status:['next','ready','blocked']},sort:'priority',direction:'desc'});
  assert.deepEqual(entries.map(x=>x.id),['sheet','compare','fixture']);
  assert.deepEqual(groupEntries(entries,'project',map).map(x=>[x.label,x.rows.length]),[["Model Studio",3]]);
  assert.ok(keys(doc.entries).includes('priority'));assert.ok(values(doc.entries,'project').includes('arch'));
});
test('deleting an entry clears single and multiple references only',()=>{
  const doc=sample();
  const e=doc.entries.find(e=>e.id==='compare');
  e.properties.other=[link('facade'),link('release'),'keep'];
  removeEntry(doc,'facade');
  assert.equal(e.properties.stream,undefined);assert.deepEqual(e.properties.other,[link('release'),'keep']);
});
test('saved views persist without copying entries',()=>{
  const d=sample();
  d.views.push({id:'questions',label:'Questions',filter:{kind:['question']},layout:'list',group:'project',sort:'title'});
  const w=parse(serialize(d));assert.equal(w.views.length,3);
  assert.equal(selectEntries(w,w.views[2]).length,1);
  assert.equal(w.entries.length,d.entries.length);
});

test('empty documents are generic and new entries receive timestamps',()=>{
  const d=emptyDocument();
  assert.equal(d.entries.length,0);
  assert.deepEqual(d.views.map(v=>v.layout),['list','board','table','cards']);
  assert.equal(typeOf(d,'note').properties.length,0);
  const row=newEntry('note','a','A','2026-01-01T12:00:00.000Z');
  assert.equal(row.createdAt,row.updatedAt);
  stamp(row,'2026-01-02T12:00:00.000Z');
  assert.notEqual(row.createdAt,row.updatedAt);
});
test('legacy schemas infer a union without altering existing values',()=>{
  const d=sample();
  d.entries.find(e=>e.id==='fixture').properties.custom=42;
  d.entries.find(e=>e.id==='compare').properties.custom='forty-two';
  const migrated=parse(serialize(d));
  assert.deepEqual(migrated.entries,d.entries);
  assert.equal(typeOf(migrated,'task').properties.find(p=>p.key==='custom').type,'Any');
  assert.ok(typeOf(migrated,'task').properties.some(p=>p.key==='priority'));
  assert.equal(migrated.entries[0].createdAt,undefined);
});
test('one schema applies to all rows of its type, with safe renaming and removal',()=>{
  const d=emptyDocument();
  d.entries.push(newEntry('note','a'),newEntry('note','b'),newEntry('object','c'));
  const schema={label:'Research note',emoji:'📚',properties:[{key:'topic',type:'Text',from:null}]};
  applyTypeSchema(d,'note',schema);
  d.entries[0].properties.topic='geometry';
  d.entries[1].properties.topic='software';
  d.views[0].filter={topic:['geometry']};
  applyTypeSchema(d,'note',{...schema,properties:[{key:'subject',type:'Text',from:'topic'}]});
  assert.equal(d.entries[0].properties.subject,'geometry');
  assert.equal(d.entries[1].properties.subject,'software');
  assert.deepEqual(d.entries[2].properties,{});
  assert.deepEqual(d.views[0].filter,{subject:['geometry']});
  assert.throws(()=>applyTypeSchema(d,'note',{...schema,properties:[{key:'subject',type:'Number',from:'subject'}]}),/incompatible/);
  assert.equal(d.entries[0].properties.subject,'geometry');
  assert.throws(()=>applyTypeSchema(d,'note',{...schema,properties:[]}),/confirmation/);
  applyTypeSchema(d,'note',{...schema,properties:[]},{allowRemove:true});
  assert.deepEqual(d.entries[0].properties,{});
});
test('type switching protects populated data and schema persists with table columns',()=>{
  const d=emptyDocument();
  d.entries.push(newEntry('task','a'));
  d.entries[0].properties.status='next';
  assert.throws(()=>changeEntryType(d,d.entries[0],'note'),/remove populated/);
  assert.equal(d.entries[0].kind,'task');
  changeEntryType(d,d.entries[0],'note',{allowRemove:true});
  assert.equal(d.entries[0].kind,'note');
  d.views[2].columns=['kind','createdAt'];
  assert.deepEqual(parse(serialize(d)),d);
});

test('all four layouts share one ordered visible-property selection',()=>{
  const d=emptyDocument();
  d.entries.push(newEntry('task','a'));
  d.entries[0].properties.status='next';
  for(const layout of ['list','cards','board','table']){
    const v={id:layout,label:layout,layout,columns:['status','notes','kind','status','title','unknown']};
    assert.deepEqual(visibleProperties(d,v),['status','notes','kind']);
    assert.deepEqual(visibleProperties(d,{...v,columns:[]}),[]);
    const loaded=parse(serialize({...d,views:[v]}));
    assert.equal(loaded.views[0].layout,layout);
    assert.deepEqual(visibleProperties(loaded,loaded.views[0]),['status','notes','kind']);
  }
});
test('legacy column settings remain intact and defaults stay compact',()=>{
  const d=emptyDocument();
  assert.ok(visibleProperties(d,{layout:'list'}).includes('status'));
  assert.ok(!visibleProperties(d,{layout:'list'}).includes('createdAt'));
  assert.ok(visibleProperties(d,{layout:'table'}).includes('createdAt'));
  const v={...d.views[2],columns:['kind','createdAt']};
  assert.deepEqual(visibleProperties(d,{...v,layout:'cards'}),['kind','createdAt']);
});

test('cards and board reserve identical slots across entry types; lists omit blanks',()=>{
  const d=emptyDocument(),task=newEntry('task','task'),note=newEntry('note','note');
  task.properties.status='next';
  task.properties.priority=0;
  task.properties.checked=false;
  task.properties.emptyLink=link('');
  const columns=['status','priority','checked','emptyLink','notes','createdAt'];
  for(const layout of ['cards','board']){
    const a=entryPropertySlots(task,columns,layout),b=entryPropertySlots(note,columns,layout);
    assert.equal(a.length,columns.length);
    assert.equal(b.length,columns.length);
    assert.deepEqual(a.map(x=>x.key),columns);
    assert.deepEqual(b.map(x=>x.key),columns);
    assert.equal(a.find(x=>x.key==='priority').empty,false);
    assert.equal(a.find(x=>x.key==='checked').empty,false);
    assert.equal(a.find(x=>x.key==='emptyLink').empty,true);
    assert.equal(b.find(x=>x.key==='status').empty,true);
  }
  assert.deepEqual(entryPropertySlots(task,columns,'list').map(x=>x.key),['status','priority','checked','createdAt']);
  assert.deepEqual(entryPropertySlots(note,columns,'list').map(x=>x.key),['createdAt']);
  assert.deepEqual(entryPropertySlots(note,[],'cards'),[]);
});

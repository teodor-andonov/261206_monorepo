import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleFor,exampleOrder,gallerySource} from '../src/examples.ts';
import {ops,parse,addDeclaration,spliceSource} from '../src/model.ts';

test('every operation has an ordered example and can be authored from its real inputs',()=>{
  assert.deepEqual([...exampleOrder].sort(),Object.keys(ops).sort());
  for(const op of exampleOrder){
    const x=exampleFor(op)!;
    const m=parse(x.source),entry=m.entries.get(x.target)!;
    assert.equal(entry.op,op);
    const {name,edit}=addDeclaration(m,op,entry.args.map(a=>a.text));
    assert.equal(parse(spliceSource(m.source,[edit])).entries.get(name)!.op,op);
  }
});
test('the first demo is one portable model with every command and separated spatial studies',()=>{
  const m=parse(gallerySource);
  assert.deepEqual([...new Set([...m.entries.values()].map(e=>e.op).filter(Boolean))].sort(),Object.keys(ops).sort());
  const a=m.entries.get('A')!.value as import('../src/geometry.ts').Point;
  const b=m.entries.get('lowA')!.value as import('../src/geometry.ts').Point;
  assert(a.p[0]<-10&&b.p[0]>5);
});
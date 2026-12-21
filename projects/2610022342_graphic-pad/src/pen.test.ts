import { expect,it } from 'vitest';
import { PenDraft,pathAnchors,constrainAngle } from './pen';
import { editablePath } from './paths';
it('constructs mixed straight/cubic paths and closes with the first tangent',()=>{
  const pen=new PenDraft();pen.begin({x:0,y:0});pen.drag({x:30,y:0});pen.commit();
  pen.begin({x:100,y:100});pen.drag({x:130,y:100});pen.commit();
  pen.begin({x:200,y:100});pen.commit();pen.begin({x:200,y:0});pen.commit();
  const commands=editablePath(pen.pathData());expect(commands.map(c=>c.type)).toEqual([2,32,32,16]);
  expect(commands[1]).toMatchObject({x1:30,y1:0,x2:70,y2:100,x:100,y:100});
  expect(pen.pathData(true)).toMatch(/z$/i);expect(pen.pathData(true)).toContain('C');
});
it('cancels a handle drag and keeps anchor-local undo/redo independent of the document',()=>{
  const pen=new PenDraft();pen.begin({x:0,y:0});pen.commit();pen.begin({x:100,y:0});pen.commit();
  const original=pen.pathData();pen.begin({x:200,y:0});pen.drag({x:220,y:30});pen.cancelDrag();expect(pen.pathData()).toBe(original);
  pen.undo();expect(pen.anchors).toHaveLength(1);pen.redo();expect(pen.pathData()).toBe(original);
  pen.undo();pen.begin({x:50,y:10});pen.commit();expect(pen.future).toHaveLength(0);
});
it('reverses cubic geometry for start-endpoint resume without changing its control polygon',()=>{
  const pen=new PenDraft(pathAnchors('M10 20C30 40 50 60 70 80L90 100',true));
  expect(editablePath(pen.pathData())).toEqual(editablePath('M90 100L70 80C50 60 30 40 10 20'));
  expect(()=>pathAnchors('M0 0L10 10Z')).toThrow(/single open/);
  expect(()=>pathAnchors('M0 0L10 10M20 20L30 30')).toThrow(/single open/);
  expect(()=>pathAnchors('M0 0A10 10 0 0 0 20 20')).toThrow(/Arc/);
});
it('constrains tangents and allows a broken incoming handle without moving the anchor',()=>{
  const pen=new PenDraft();pen.begin({x:0,y:0});pen.drag({x:100,y:2},true,true);
  expect(pen.anchors[0]).toEqual({point:{x:0,y:0},incoming:undefined,outgoing:{x:Math.hypot(100,2),y:0}});
  const p=constrainAngle({x:10,y:10},{x:20,y:20});expect(Math.atan2(p.y-10,p.x-10)*180/Math.PI).toBeCloseTo(45);
});
it('accepts browser coordinate objects whose x/y are prototype accessors',()=>{
  class BrowserPoint {get x(){return 40;}get y(){return 60;}}
  const pen=new PenDraft();pen.begin(new BrowserPoint());pen.drag(new BrowserPoint());pen.commit();
  pen.begin({x:100,y:100});pen.commit();expect(pen.pathData()).toBe('M40 60C40 60 100 100 100 100');
});

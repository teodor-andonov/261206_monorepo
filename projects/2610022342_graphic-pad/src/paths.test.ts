import { expect,it } from 'vitest';
import { editablePath,encodePath,splitAfter,removeNode,movePathNode,shapeNode,toggleClosed } from './paths';
it('splits a cubic exactly with de Casteljau without altering the original commands',()=>{
  const original=editablePath('M0 0C0 80 100 80 100 0'),before=encodePath(original),split=splitAfter(original,0);
  expect(split[1]).toMatchObject({x:50,y:60,x1:0,y1:40,x2:25,y2:60});expect(split[2]).toMatchObject({x:100,y:0,x1:75,y1:60,x2:100,y2:40});expect(encodePath(original)).toBe(before);
});
it('moves neighboring handles with an anchor and preserves separate subpaths',()=>{
  const path=editablePath('M0 0C10 0 20 0 30 0C40 0 50 0 60 0M100 100L200 100L200 200Z');
  const moved=movePathNode(path,1,{x:35,y:10});expect(moved[1]).toMatchObject({x2:25,y2:10});expect(moved[2]).toMatchObject({x1:45,y1:10});
  const opened=toggleClosed(path,4);expect(opened.at(-1)!.type).not.toBe(1);expect(opened.slice(0,3)).toEqual(path.slice(0,3));
  const deleted=removeNode(path,3);expect(deleted[3]).toMatchObject({type:2,x:200,y:100});
});
it('makes native smooth/corner handles and refuses unsafe deletion/unsupported arcs',()=>{
  const path=editablePath('M0 0L30 20L60 0'),curved=shapeNode(path,1,true);expect(curved[1].type).toBe(32);expect(curved[2].type).toBe(32);
  expect(shapeNode(curved,1,false)[1]).toMatchObject({x2:30,y2:20});
  expect(()=>removeNode(editablePath('M0 0L20 20'),1)).toThrow('two nodes');
  expect(()=>editablePath('M0 0A20 20 0 0 1 40 0')).toThrow('Arc paths');
});
it('preserves a smooth tangent while dragging and lets Alt break it without moving adjacent anchors',()=>{
  const path=editablePath('M0 0C10 0 20 0 30 0C40 0 50 0 60 0');
  const smooth=movePathNode(path,1,{x:30,y:-20},'2',false);
  expect(smooth[2]).toMatchObject({x1:30,y1:10,x:60,y:0});expect(smooth[1]).toMatchObject({x:30,y:0});
  const broken=movePathNode(path,1,{x:30,y:-20},'2',true);expect(broken[2]).toEqual(path[2]);
});

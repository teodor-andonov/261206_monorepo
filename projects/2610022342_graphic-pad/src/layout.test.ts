import { expect, it } from 'vitest';
import { alignDeltas, distributeDeltas } from './layout';
it('aligns different geometric boxes to an explicit target without changing sizes',()=>{
  const boxes=[{x:-20,y:50,width:40,height:10},{x:100,y:80,width:20,height:30}],target={x:0,y:0,width:200,height:100};
  expect(alignDeltas(boxes,target,'right')).toEqual([{x:180,y:0},{x:80,y:0}]);
  expect(alignDeltas(boxes,target,'middle')).toEqual([{x:0,y:-5},{x:0,y:-45}]);
});
it('distributes equal gaps in spatial order, preserving input ordering and endpoints',()=>{
  const boxes=[{x:80,y:0,width:20,height:10},{x:0,y:0,width:10,height:10},{x:30,y:0,width:20,height:10}];
  expect(distributeDeltas(boxes,'x',{x:0,y:0,width:100,height:10})).toEqual([{x:0,y:0},{x:0,y:0},{x:5,y:0}]);
  expect(distributeDeltas(boxes.slice(0,2),'x',{x:0,y:0,width:100,height:10})).toEqual([{x:0,y:0},{x:0,y:0}]);
});

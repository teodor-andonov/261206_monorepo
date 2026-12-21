import test from 'node:test';
import assert from 'node:assert/strict';
import {fitWidth,zoomAt,toWorld,clampZoom} from '../src/canvas-camera.mjs';
import {tracks,cellAt,areaRect,moveAreas,resizeArea,fitArea,editCanvas,locate,canContain} from '../src/canvas-geometry.mjs';

test('V4 zoom anchors the cursor without changing logical coordinates and clamps 10–400%',()=>{
 const camera=fitWidth(848),point={x:300,y:160};
 assert.deepEqual(toWorld(camera,point),toWorld(zoomAt(camera,2,point),point));
 assert.equal(camera.zoom,.5);assert.equal(clampZoom(0),.1);assert.equal(clampZoom(9),4);
});
test('V4 track snapping accounts for intrinsic row heights, padding and gaps',()=>{
 const g={x:tracks([100,100,100],20,10),y:tracks([20,180,50],30,16)};
 assert.equal(cellAt(g.y,90),2);assert.equal(cellAt(g.y,49),1);assert.equal(cellAt(g.x,125),1);
 assert.deepEqual(areaRect(g,{x1:2,y1:2,x2:4,y2:4}),{left:130,top:66,width:210,height:246});
 assert.deepEqual(resizeArea({x1:1,y1:1,x2:2,y2:2},'se',g,{x:340,y:312}),{x1:1,y1:1,x2:4,y2:4});
});
test('V4 sibling movement clamps the entire group and preserves relative geometry',()=>{
 const areas=[{x1:1,y1:1,x2:3,y2:2},{x1:3,y1:2,x2:4,y2:4}];
 assert.deepEqual(moveAreas(areas,100,-100,5,4),[{x1:3,y1:1,x2:5,y2:2},{x1:5,y1:2,x2:6,y2:4}]);
 assert.deepEqual(fitArea(areas[1],1,1,40,-1),{x1:1,y1:1,x2:2,y2:2});
});
const area={x1:1,y1:1,x2:2,y2:2};
const tree=()=>[{id:'root',type:'card',columns:2,rows:2,children:[{id:'a',type:'card',columns:1,rows:1,area,children:[{id:'nested',type:'text',area,text:'Hi'}]},{id:'b',type:'card',columns:1,rows:1,area,children:[]},{id:'slot',type:'card',slot:'main',area,children:[]}]}];
test('V4 duplicate stacks, renews descendants and leaves grid/content untouched',()=>{
 const nodes=tree();let i=0;const result=editCanvas(nodes,['a','b'],{kind:'duplicate'},{makeId:()=>`copy-${++i}`});
 assert.equal(result.nodes[0].children.length,5);assert.equal(nodes[0].children.length,3);
 assert.deepEqual(result.ids,['copy-1','copy-3']);assert.deepEqual(result.nodes[0].children.at(-2).area,area);
 assert.equal(result.nodes[0].rows,2);assert.equal(result.nodes[0].columns,2);
 assert.equal(locate(result.nodes,'copy-2').node.text,'Hi');
});
test('V4 reparent changes only parent/order/area, never grows a destination',()=>{
 const result=editCanvas(tree(),['nested'],{kind:'reparent',parent:'b',area});
 assert.equal(locate(result.nodes,'nested').parent.id,'b');assert.equal(locate(result.nodes,'b').node.rows,1);
 assert.throws(()=>editCanvas(tree(),['a'],{kind:'reparent',parent:'a',area}));
 assert.throws(()=>editCanvas(tree(),['a'],{kind:'reparent',parent:'nested',area}));
 assert.throws(()=>editCanvas(tree(),['a'],{kind:'reparent',parent:'slot',area}));
});
test('V4 required/root/generated boundaries and sibling-only transactions are atomic',()=>{
 for(const kind of ['duplicate','delete']){assert.throws(()=>editCanvas(tree(),['slot'],{kind}));assert.throws(()=>editCanvas(tree(),['root'],{kind}));assert.throws(()=>editCanvas(tree(),['a','nested'],{kind}))}
 assert.throws(()=>editCanvas(tree(),['slot'],{kind:'reparent',parent:'b',area}));
 assert.equal(canContain({type:'card',source:{kind:'assets'}}),false);assert.equal(canContain({type:'card',reference:'foo'}),false);
 const result=editCanvas(tree(),['a','b'],{kind:'delete'});assert.deepEqual(result.nodes[0].children.map(n=>n.id),['slot']);
});
test('V4 stack order moves siblings one step without changing geometry',()=>{
 const nodes=tree();const moved=editCanvas(nodes,['a'],{kind:'order',direction:'forward'}).nodes;
 assert.deepEqual(moved[0].children.map(n=>n.id),['b','a','slot']);assert.deepEqual(locate(moved,'a').node.area,area);
 assert.deepEqual(editCanvas(moved,['a'],{kind:'order',direction:'backward'}).nodes,nodes);
});

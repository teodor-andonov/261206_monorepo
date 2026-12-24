import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as project from '../portable-project/project.ts';
import {collectEvaluation} from '../portable-project/publication-model.ts';
import {makeDrawing,drawingSvg,pixelSize} from '../portable-project/drawing.ts';
import {page,view,camera} from '../portable-project/core.ts';
const model=collectEvaluation(project);
test('physical drawings preserve project-owned camera/colors, placements, legend and schedule rows; diagnose invalid output',()=>{
 const d=makeDrawing(model,'facadeSheet');assert.deepEqual([d.widthMm,d.heightMm],[420,297]);
 assert(d.marks.some(m=>m.type==='text'&&m.text==='Within limit'));assert(d.marks.some(m=>m.fill==='#4e9e95'));assert(d.marks.some(m=>m.fill==='#e47745'));
 for(const row of model.values.assessment.properties!.rows as {id:string}[])assert(d.marks.some(m=>m.type==='text'&&m.text===row.id));
 const svg=drawingSvg(d);assert.match(svg,/width="420mm" height="297mm"/);assert.match(svg,/no exact hidden-line removal/);assert(!svg.includes('Commands'));
 assert.deepEqual(pixelSize(d,150),{width:2480,height:1754});
 const bad={...model,values:{...model.values,badView:view(['missing'],camera('front'),{})}};assert.throws(()=>makeDrawing(bad,'badView'),/Unresolved view/);
 const tiny={...model,values:{...model.values,small:page('Tiny',[{type:'table',ref:'facadeSchedule',x:.1,y:.1,w:.3,h:.3}],{widthMm:50,heightMm:50})}};assert.throws(()=>makeDrawing(tiny,'small'),/overflow/i);
});

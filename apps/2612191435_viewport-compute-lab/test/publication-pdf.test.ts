import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {PDFDocument,PDFArray,PDFRawStream,decodePDFRawStream} from 'pdf-lib';
import {drawingPdf} from '../portable-project/publish-pdf.ts';
import {makeDrawing} from '../portable-project/drawing.ts';
import {collectEvaluation} from '../portable-project/publication-model.ts';
import * as project from '../portable-project/project.ts';
const font=readFileSync(new URL('../portable-project/assets/NotoSans-Regular.ttf',import.meta.url));
test('mixed A4/A3 PDF uses embedded text and vector content operators, no raster XObjects',async()=>{
 const model=collectEvaluation(project),drawings=['buildingSheet','facadeSheet'].map(n=>makeDrawing(model,n));
 const result=await drawingPdf(drawings,font,'study'),d=await PDFDocument.load(result.bytes);
 assert.equal(d.getPageCount(),2);assert.deepEqual(result.pages.map(p=>p.rasterImages),[0,0]);
 for(const [i,p] of d.getPages().entries()){
  const size=p.getSize();assert(Math.abs(size.width-drawings[i].widthMm*72/25.4)<.001);assert(Math.abs(size.height-drawings[i].heightMm*72/25.4)<.001);
  const contents=p.node.Contents();assert(contents instanceof PDFArray);
  const ops=contents.asArray().map(ref=>{const stream=d.context.lookup(ref);assert(stream instanceof PDFRawStream);return new TextDecoder().decode(decodePDFRawStream(stream).decode())}).join('\n');
  assert.match(ops,/\bBT\b/);assert.match(ops,/\bTj\b/);assert.match(ops,/\bm\b/);assert.match(ops,/\bl\b/);assert(!/\bDo\b/.test(ops));
 }
 const second=await drawingPdf(drawings,font,'study');assert.deepEqual(second.bytes,result.bytes);
 const modified={...drawings[0],marks:[...drawings[0].marks,{type:'text' as const,x:10,y:10,size:3,text:'Фасада Δ ± m²',fill:'#111111'}]};assert((await drawingPdf([modified],font,'unicode')).bytes.length>0);
});

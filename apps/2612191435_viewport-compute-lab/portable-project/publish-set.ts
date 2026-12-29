import {publishData,validatePublication,revision,type PublicationRequest,type Artifact} from './publish-data.ts';
import {publishDrawings,publicationFont,type PngRenderer} from './publish-drawings.ts';
import {makeDrawing,pixelSize} from './drawing.ts';
import {drawingPdf} from './publish-pdf.ts';
import {export3dm,type ExportReport} from './rhino-export.ts';
import type {Evaluation,ProjectFiles} from './publication-model.ts';
export type PublicationAdapters={png?:PngRenderer;rhino?:()=>Promise<any>};
export async function publishSet(model:Evaluation,files:ProjectFiles,request:PublicationRequest,adapters:PublicationAdapters={}):Promise<Artifact[]>{
 validatePublication(request);const formats=request.formats??['json','csv'];
 if(formats.some(f=>!['json','csv','svg','png','pdf','3dm'].includes(f)))throw Error('Unknown publication format');
 const artifacts=[...await publishData(model,files,request),...await publishDrawings(model,files,request,adapters.png)];
 let rhinoReport:ExportReport|undefined,pdfPages:Awaited<ReturnType<typeof drawingPdf>>['pages']|undefined;
 if(formats.includes('3dm')){
  if(!adapters.rhino)throw Error('Optional Rhino codec unavailable');
  if(!request.occurrences.length)throw Error('Select model occurrences for 3DM output');
  const result=export3dm(await adapters.rhino(),model.values,{occurrences:request.occurrences,units:'meters',fidelity:request.rhinoFidelity??'native-only'});
  rhinoReport=result.report;if(result.report.objects.some(o=>o.guid))artifacts.push({name:request.name+'.3dm',data:result.bytes,mediaType:'application/octet-stream'});
 }
 const names=[...new Set([...(request.views??[]),...(request.pages??[])])];
 if(formats.includes('pdf')){
  if(!names.length)throw Error('Select views or pages for the PDF');
  // Pages retain their own physical sizes; individual named views are standalone sheets.
  const selected=names.map(name=>makeDrawing(model,name)),result=await drawingPdf(selected,publicationFont(files),request.name);
  pdfPages=result.pages;artifacts.push({name:request.name+'.pdf',data:result.bytes,mediaType:'application/pdf'});
 }
 if(formats.includes('pdf')||formats.includes('3dm')){
  const drawings=formats.some(f=>f==='svg'||f==='png'||f==='pdf')?names.map(name=>{const d=makeDrawing(model,name);return {name,widthMm:d.widthMm,heightMm:d.heightMm,...(formats.includes('png')?{dpi:request.dpi??150,pixels:pixelSize(d,request.dpi??150)}:{}),diagnostics:d.diagnostics}}):[];
  artifacts.push({name:request.name+'-report.json',mediaType:'application/json',data:JSON.stringify({schema:'vcl-publication-report-1',request,revision:await revision(files),artifacts:artifacts.map(a=>({name:a.name,mediaType:a.mediaType})),drawings,pdfPages,rhino:rhinoReport},null,2)+'\n'});
 }
 return artifacts;
}

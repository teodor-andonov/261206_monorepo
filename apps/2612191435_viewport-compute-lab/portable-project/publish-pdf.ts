import type {Drawing,DrawMark} from './drawing.ts';
export type PdfPageReport={name:string;widthMm:number;heightMm:number;vectorMarks:number;textMarks:number;rasterImages:0;diagnostics:string[]};
const pt=72/25.4;
// Optional codecs are loaded by this publication adapter only, never geometry evaluation.
export async function drawingPdf(drawings:Drawing[],fontBytes:Uint8Array,name:string){
 const [{PDFDocument,rgb},fontkit]=await Promise.all([import('pdf-lib'),import('@pdf-lib/fontkit')]);
 const document=await PDFDocument.create({updateMetadata:false});document.registerFontkit(fontkit.default);
 document.setTitle(name);document.setProducer('Archbook Prototype 03 — vector drawing publication');
 document.setSubject('Sampled geometry and depth sorting; no exact hidden-line removal. Vector paths and embedded text. No raster images.');
 const font=await document.embedFont(fontBytes,{subset:true}),glyphs=new Set(font.getCharacterSet());
 const color=(s?:string)=>s&&s!=='none'?rgb(parseInt(s.slice(1,3),16)/255,parseInt(s.slice(3,5),16)/255,parseInt(s.slice(5,7),16)/255):undefined;
 const report:PdfPageReport[]=[];
 for(const d of drawings){
  const height=d.heightMm*pt,page=document.addPage([d.widthMm*pt,height]);let vectors=0,texts=0;
  for(const mark of d.marks){
   const common={color:color(mark.fill),borderColor:color(mark.stroke),borderWidth:mark.stroke?(mark.strokeWidth??0)*pt:0,opacity:mark.opacity,borderOpacity:1};
   switch(mark.type){
    case 'rect':page.drawRectangle({...common,x:mark.x*pt,y:height-(mark.y+mark.h)*pt,width:mark.w*pt,height:mark.h*pt});vectors++;break;
    case 'circle':page.drawCircle({...common,x:mark.cx*pt,y:height-mark.cy*pt,size:mark.r*pt});vectors++;break;
    case 'polygon':case 'polyline':{
     const path=mark.points.map(([x,y],i)=>(i?'L ':'M ')+Number((x*pt).toFixed(5))+' '+Number((y*pt).toFixed(5))).join(' ')+(mark.type==='polygon'?' Z':'');
     page.drawSvgPath(path,{...common,x:0,y:height});vectors++;break;
    }
    case 'text':{
     for(const c of mark.text)if(!glyphs.has(c.codePointAt(0)!))throw Error('Unsupported PDF font glyph in '+d.name+': '+c);
     page.drawText(mark.text,{x:mark.x*pt,y:height-mark.y*pt,size:mark.size*pt,font,color:color(mark.fill),lineHeight:mark.size*pt});texts++;break;
    }
    default:throw Error('Unsupported PDF drawing mark; no silent raster fallback');
   }
  }
  report.push({name:d.name,widthMm:d.widthMm,heightMm:d.heightMm,vectorMarks:vectors,textMarks:texts,rasterImages:0,diagnostics:d.diagnostics});
 }
 return {bytes:await document.save({useObjectStreams:false}),pages:report};
}

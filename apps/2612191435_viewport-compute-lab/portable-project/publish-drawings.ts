import {makeDrawing,drawingSvg,pixelSize,type Drawing} from './drawing.ts';
import type {PublicationRequest,Artifact} from './publish-data.ts';
import type {Evaluation,ProjectFiles} from './publication-model.ts';
export type PngRenderer=(drawing:Drawing,font:Uint8Array,dpi:number)=>Promise<Uint8Array>;
export const publicationFont=(files:ProjectFiles)=>{const font=files['assets/NotoSans-Regular.ttf'];if(!(font instanceof Uint8Array))throw Error('Missing bundled publication font assets/NotoSans-Regular.ttf');return font};
function pngResolution(png:Uint8Array,dpi:number){
 // PNG physical-resolution chunk (pixels/metre) after IHDR, with standard CRC32.
 const chunk=new Uint8Array(21),view=new DataView(chunk.buffer),ppm=Math.round(dpi/.0254);
 view.setUint32(0,9);chunk.set([112,72,89,115],4);view.setUint32(8,ppm);view.setUint32(12,ppm);chunk[16]=1;
 let crc=0xffffffff;for(const b of chunk.subarray(4,17)){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}view.setUint32(17,(crc^0xffffffff)>>>0);
 const out=new Uint8Array(png.length+chunk.length);out.set(png.subarray(0,33));out.set(chunk,33);out.set(png.subarray(33),54);return out;
}
export async function renderPng(drawing:Drawing,font:Uint8Array,dpi:number,wasm:Promise<typeof import('@resvg/resvg-wasm')>){
 const {Resvg}=await wasm,pixels=pixelSize(drawing,dpi),renderer=new Resvg(drawingSvg(drawing,undefined,pixels),{font:{fontBuffers:[font],defaultFontFamily:'Noto Sans',sansSerifFamily:'Noto Sans'},background:'#ffffff'});
 try{const image=renderer.render();try{if(image.width!==pixels.width||image.height!==pixels.height)throw Error('PNG renderer changed requested dimensions');return pngResolution(image.asPng(),dpi)}finally{image.free()}}finally{renderer.free()}
}
export async function publishDrawings(model:Evaluation,files:ProjectFiles,request:PublicationRequest,renderer?:PngRenderer){
 const artifacts:Artifact[]=[],formats=request.formats??[],names=[...new Set([...(request.views??[]),...(request.pages??[])])];
 if(!names.length||!formats.some(f=>f==='svg'||f==='png'))return artifacts;
 const font=publicationFont(files);
 for(const name of names){
  if(request.views?.includes(name)&&model.values[name]?.kind!=='view'||request.pages?.includes(name)&&model.values[name]?.kind!=='page')throw Error('Wrong named drawing kind: '+name);
  const drawing=makeDrawing(model,name);
  if(formats.includes('svg'))artifacts.push({name:request.name+'-'+name+'.svg',data:drawingSvg(drawing,font),mediaType:'image/svg+xml'});
  if(formats.includes('png')){if(!renderer)throw Error('PNG renderer unavailable');artifacts.push({name:request.name+'-'+name+'.png',data:await renderer(drawing,font,request.dpi??150),mediaType:'image/png'})}
 }
 return artifacts;
}

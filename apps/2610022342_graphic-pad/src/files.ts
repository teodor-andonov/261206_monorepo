import { parseSvg } from './document';
export type SvgFileHandle = { name: string; getFile(): Promise<File>; createWritable(): Promise<{ write(s:string):Promise<void>; close():Promise<void>; abort?():Promise<void> }> };
export class SvgFileConflict extends Error { constructor(public disk:string){super('The SVG changed on disk. Reload it or save a local copy.');} }
export async function writeSvgFile(handle:SvgFileHandle,source:string,expectedDisk?:string) {
  parseSvg(source);
  if(expectedDisk!==undefined){const disk=await(await handle.getFile()).text();if(disk!==expectedDisk&&disk!==source)throw new SvgFileConflict(disk);}
  const stream=await handle.createWritable();
  try{await stream.write(source);await stream.close();}catch(error){try{await stream.abort?.();}catch{/* Keep the original error. */}throw error;}
}

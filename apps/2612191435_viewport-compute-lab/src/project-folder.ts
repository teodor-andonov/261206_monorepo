import type {ProjectFiles} from './portable-eval.ts';
export type Folder=FileSystemDirectoryHandle&{values():AsyncIterable<FileSystemHandle>};
const safeSegment=/^[A-Za-z0-9_-]+$/;
const safeFile=/^[A-Za-z0-9_-]+\.(ts|json|md)$/;
const ignored=new Set(['node_modules','dist','build','coverage','exports']);
export const safeAssetPath=(path:string)=>path==='assets/NotoSans-Regular.ttf'||/^assets\/[A-Za-z0-9_-]+\.3dm$/.test(path);
const assetLimit=100*1024*1024;
export function safeProjectPath(path:string){
 if(safeAssetPath(path))return true;const parts=path.split('/');return parts.length>0&&safeFile.test(parts.at(-1)!)&&parts.slice(0,-1).every(p=>safeSegment.test(p)&&!ignored.has(p));
}
export function validateProject(next:unknown):ProjectFiles{
 if(!next||typeof next!=='object'||Array.isArray(next))throw Error('Invalid project files');
 const f=next as ProjectFiles;
 if(typeof f['project.ts']!=='string'||Object.entries(f).some(([name,value])=>!safeProjectPath(name)||(safeAssetPath(name)?!(value instanceof Uint8Array):typeof value!=='string')))throw Error('Project requires project.ts and safe local source paths');
 if(Object.values(f).reduce((n,v)=>n+(typeof v==='string'?v.length:0),0)>500000)throw Error('Project source exceeds 500 KB');
 if(Object.values(f).reduce((n,v)=>n+(typeof v==='string'?0:v.byteLength),0)>assetLimit)throw Error('Project assets exceed 100 MB');
 return {...f};
}
export function sameFile(a:ProjectFiles[string]|undefined,b:ProjectFiles[string]|undefined){return a===b||a instanceof Uint8Array&&b instanceof Uint8Array&&a.length===b.length&&a.every((v,i)=>v===b[i])}
export function sameFiles(a:ProjectFiles,b:ProjectFiles){const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameFile(a[k],b[k]))}
export type Snapshot={app:ProjectFiles;disk:ProjectFiles};
export function syncDirection(app:ProjectFiles,disk:ProjectFiles,baseline:Snapshot):'none'|'push'|'pull'|'choose'{
 const appChanged=!sameFiles(app,baseline.app),diskChanged=!sameFiles(disk,baseline.disk);
 return appChanged&&diskChanged?'choose':appChanged?'push':diskChanged?'pull':'none';
}
export async function readFolder(folder:Folder):Promise<ProjectFiles>{
 const files:ProjectFiles={};let size=0,assetSize=0;
 async function scan(dir:Folder,prefix:string,depth:number){
  if(depth>8)throw Error('Project folders are limited to eight levels');
  for await(const entry of dir.values()){
   const path=prefix+entry.name;
   if(entry.kind==='directory'&&safeSegment.test(entry.name)&&!ignored.has(entry.name)){await scan(entry as Folder,path+'/',depth+1);continue}
   if(entry.kind!=='file'||!safeProjectPath(path))continue;
   const file=await (entry as FileSystemFileHandle).getFile();if(safeAssetPath(path)){assetSize+=file.size;if(assetSize>assetLimit)throw Error('Project assets exceed 100 MB');files[path]=new Uint8Array(await file.arrayBuffer());continue}size+=file.size;if(size>500000)throw Error('Project source exceeds 500 KB');
   files[path]=await file.text();
  }
 }
 await scan(folder,'',0);return files;
}
export async function writeFolder(folder:Folder,desired:ProjectFiles,previous:ProjectFiles){
 for(const [path,text] of Object.entries(validateProject(desired))){
  if(sameFile(previous[path],text))continue;
  const parts=path.split('/'),name=parts.pop()!;let dir=folder;
  for(const part of parts)dir=await dir.getDirectoryHandle(part,{create:true}) as Folder;
  const handle=await dir.getFileHandle(name,{create:true}),writer=await handle.createWritable();
  await writer.write(typeof text==='string'?text:new Uint8Array(text));await writer.close();
 }
}

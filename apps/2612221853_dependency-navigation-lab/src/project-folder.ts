import type {Files} from './portable-eval.ts';
export type Folder=FileSystemDirectoryHandle&{values():AsyncIterable<FileSystemHandle>};
const safeSegment=/^[A-Za-z0-9_-]+$/;
const safeFile=/^[A-Za-z0-9_-]+\.(ts|json|md)$/;
const ignored=new Set(['node_modules','dist','build','coverage']);
export function safeProjectPath(path:string){
 const parts=path.split('/');return parts.length>0&&safeFile.test(parts.at(-1)!)&&parts.slice(0,-1).every(p=>safeSegment.test(p)&&!ignored.has(p));
}
export function validateProject(next:unknown):Files{
 if(!next||typeof next!=='object'||Array.isArray(next))throw Error('Invalid project files');
 const f=next as Files;
 if(!f['project.ts']||Object.entries(f).some(([name,value])=>!safeProjectPath(name)||typeof value!=='string'))throw Error('Project requires project.ts and safe local source paths');
 if(Object.values(f).reduce((n,v)=>n+v.length,0)>500000)throw Error('Project source exceeds 500 KB');
 return {...f};
}
export function sameFiles(a:Files,b:Files){const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&a[k]===b[k])}
export type Snapshot={app:Files;disk:Files};
export function syncDirection(app:Files,disk:Files,baseline:Snapshot):'none'|'push'|'pull'|'choose'{
 const appChanged=!sameFiles(app,baseline.app),diskChanged=!sameFiles(disk,baseline.disk);
 return appChanged&&diskChanged?'choose':appChanged?'push':diskChanged?'pull':'none';
}
export async function readFolder(folder:Folder):Promise<Files>{
 const files:Files={};let size=0;
 async function scan(dir:Folder,prefix:string,depth:number){
  if(depth>8)throw Error('Project folders are limited to eight levels');
  for await(const entry of dir.values()){
   const path=prefix+entry.name;
   if(entry.kind==='directory'&&safeSegment.test(entry.name)&&!ignored.has(entry.name)){await scan(entry as Folder,path+'/',depth+1);continue}
   if(entry.kind!=='file'||!safeProjectPath(path))continue;
   const file=await (entry as FileSystemFileHandle).getFile();size+=file.size;if(size>500000)throw Error('Project source exceeds 500 KB');
   files[path]=await file.text();
  }
 }
 await scan(folder,'',0);return files;
}
export async function writeFolder(folder:Folder,desired:Files,previous:Files){
 for(const [path,text] of Object.entries(validateProject(desired))){
  if(previous[path]===text)continue;
  const parts=path.split('/'),name=parts.pop()!;let dir=folder;
  for(const part of parts)dir=await dir.getDirectoryHandle(part,{create:true}) as Folder;
  const handle=await dir.getFileHandle(name,{create:true}),writer=await handle.createWritable();
  await writer.write(text);await writer.close();
 }
}

import { invariant } from '../core/json.js';
import { formatFromName, encodeDocument, decodeDocument } from '../formats/index.js';
import { MAX_FILE_BYTES } from '../formats/resources.js';

const PICKER_TYPES=[
  {description:"Penbook HTML",accept:{"text/html":[".html",".htm"]}},
  {description:"Penbook JSON",accept:{"application/json":[".json"]}}
];
const cancelled=e=>e?.name==="AbortError";
function validFileName(name){
  invariant(typeof name==="string"&&name.trim()===name&&name.length>0&&name.length<=180&&!/[\\/\x00-\x1f]/.test(name)&&name!=="."&&name!=="..","file","invalid file name");
  formatFromName(name);return name;
}
function suggestedName(title,format="html"){
  const base=String(title||"Untitled").replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").replace(/[. ]+$/,"").trim().slice(0,140)||"Untitled";
  return base.replace(/\.(?:html?|json)$/i,"")+"."+format;
}
async function readLocalFile(file,registry,dom=globalThis.document){
  invariant(file.size<=MAX_FILE_BYTES,"file","file exceeds 256 MiB limit");
  const format=formatFromName(file.name),decoded=await decodeDocument(await file.text(),registry,format,dom);
  return {...decoded,name:file.name,format};
}
async function writeEncoded(handle,encoded){
  invariant(handle?.kind==="file"&&typeof handle.createWritable==="function","save","writable file handle required");
  const blob=new Blob([encoded.text],{type:encoded.mime});
  invariant(blob.size<=MAX_FILE_BYTES,"save","encoded file exceeds 256 MiB limit");
  const stream=await handle.createWritable();
  try{await stream.write(blob);await stream.close();}
  catch(error){try{await stream.abort?.();}catch{}throw error;}
}
async function saveToHandle(engine,registry,handle,dom=globalThis.document){
  const encoded=await encodeDocument(engine,registry,formatFromName(handle.name),dom);
  await writeEncoded(handle,encoded);
  engine.markSaved(encoded.snapshot);
  return encoded;
}
async function listFolder(folder){
  invariant(folder?.kind==="directory","folder","directory handle required");
  const entries=[];
  for await(const [name,handle] of folder.entries()){
    if(handle.kind!=="file")continue;
    try{formatFromName(name);}catch{continue;}
    entries.push({name,handle});
  }
  return entries.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:"base"}));
}
async function createInFolder(folder,name,encoded,{overwrite=false}={}){
  validFileName(name);
  let existing=null;
  try{existing=await folder.getFileHandle(name);}catch(e){if(e.name!=="NotFoundError")throw e;}
  invariant(!existing||overwrite,"folder","File already exists; choose another name or explicitly overwrite");
  const handle=existing||await folder.getFileHandle(name,{create:true});
  await writeEncoded(handle,encoded);
  return handle;
}
export { PICKER_TYPES, cancelled, validFileName, suggestedName, readLocalFile, writeEncoded, saveToHandle, listFolder, createInFolder };

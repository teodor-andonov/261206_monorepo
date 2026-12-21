import { invariant } from '../core/json.js';
import { jsonFormat } from './json.js';
import { htmlFormat } from './html.js';
import { MAX_FILE_BYTES } from './resources.js';

function registerFormats(registry){return registry.register("format",jsonFormat).register("format",htmlFormat);}
function formatFromName(name){
  if(/\.html?$/i.test(name))return "html";
  if(/\.json$/i.test(name))return "json";
  throw Error("Unsupported file extension; choose HTML or JSON");
}
async function encodeDocument(engine,registry,format="html",dom=globalThis.document){
  const snapshot=engine.exportSnapshot(),adapter=registry.require("format",format);
  const text=await adapter.encode({...snapshot,registry,dom});
  invariant(typeof text==="string","format","expected encoded text");
  invariant(new Blob([text]).size<=MAX_FILE_BYTES,"format","encoded file exceeds 256 MiB limit");
  return {text,snapshot:snapshot.document,mime:adapter.mime,extension:adapter.extension};
}
async function decodeDocument(text,registry,format,dom=globalThis.document){
  return registry.require("format",format).decode(text,{registry,dom});
}
export { registerFormats, formatFromName, encodeDocument, decodeDocument };

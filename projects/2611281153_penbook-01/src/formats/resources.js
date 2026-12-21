import { invariant, record, own, assertJson } from '../core/json.js';
import { ResourceStore } from '../resources/store.js';
import { validateDocument } from '../core/model.js';

const MAX_FILE_BYTES=256*1024*1024;
const MAX_RESOURCE_BYTES=128*1024*1024;
function toBase64(bytes){
  // Chunk at a multiple of three; avoid spreading large typed arrays.
  const chunks=[];
  for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
  return chunks.join("");
}
function fromBase64(value,length){
  invariant(typeof value==="string"&&Number.isSafeInteger(length)&&length>=0&&length<=MAX_RESOURCE_BYTES,"resource","invalid payload or size limit");
  invariant(value.length===4*Math.ceil(length/3),"resource","base64 length mismatch");
  invariant(!/[^A-Za-z0-9+/=]/.test(value)&&!/=/.test(value.slice(0,-2)),"resource","invalid base64");
  let raw;try{raw=atob(value);}catch{throw Error("resource: malformed base64");}
  invariant(raw.length===length,"resource","decoded length mismatch");
  const out=new Uint8Array(length);for(let i=0;i<length;i++)out[i]=raw.charCodeAt(i);
  invariant(toBase64(out)===value,"resource","noncanonical base64");
  return out;
}
function validateInput(text){
  invariant(typeof text==="string"&&text.length<=MAX_FILE_BYTES,"file","text exceeds supported size");
}
function encodePayloads(document,resources){
  const payloads={};let total=0;
  for(const [id,meta] of Object.entries(document.resources)){
    invariant(meta.byteLength<=MAX_RESOURCE_BYTES,"resource."+id,"resource size limit");
    total+=meta.byteLength;invariant(total<=MAX_RESOURCE_BYTES,"resources","total embedded bytes limit");
    payloads[id]=toBase64(resources.read(id));
  }
  return payloads;
}
function reconstruct(document,payloads,registry){
  assertJson(document);assertJson(payloads);record(payloads,"resourcePayloads");record(document.resources,"resources");
  const resources=new ResourceStore();let total=0;
  for(const id of Object.keys(payloads))invariant(own(document.resources,id),"resources."+id,"orphan payload");
  for(const [id,meta] of Object.entries(document.resources)){
    invariant(own(payloads,id),"resources."+id,"missing binary payload");
    total+=meta.byteLength;invariant(Number.isSafeInteger(total)&&total<=MAX_RESOURCE_BYTES,"resources","total embedded bytes limit");
    resources.put(fromBase64(payloads[id],meta.byteLength),meta.mime,{id});
  }
  validateDocument(document,registry,resources);
  return {document,resources};
}
function safeScriptJSON(value){
  return JSON.stringify(value,null,2).replace(/[<>&\u2028\u2029]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
}
export { MAX_FILE_BYTES, MAX_RESOURCE_BYTES, toBase64, fromBase64, validateInput, encodePayloads, reconstruct, safeScriptJSON };

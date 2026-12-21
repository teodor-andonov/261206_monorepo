import { invariant, assertJson, own } from '../core/json.js';
import { validateDocument } from '../core/model.js';
import { encodePayloads, reconstruct, validateInput } from './resources.js';

const jsonFormat={
  id:"json",extension:".json",mime:"application/json",
  encode({document,resources,registry}){
    validateDocument(document,registry,resources);
    const payloads=encodePayloads(document,resources);
    // Asset-free files are exactly the authoritative source. For embedded assets,
    // a separate top-level envelope keeps binary payloads out of source inspection.
    const value=Object.keys(payloads).length?{format:"penbook-json",version:1,document,resourcePayloads:payloads}:document;
    const text=JSON.stringify(value,null,2)+"\n";validateInput(text);return text;
  },
  decode(text,{registry}){
    validateInput(text);const value=JSON.parse(text);assertJson(value);
    invariant(value&&typeof value==="object"&&!Array.isArray(value),"JSON","expected object");
    if(value.format==="penbook-json"){
      invariant(value.version===1&&own(value,"document")&&own(value,"resourcePayloads"),"JSON","invalid embedded resource envelope");
      return reconstruct(value.document,value.resourcePayloads,registry);
    }
    return reconstruct(value,{},registry);
  }
};
export { jsonFormat };

import type {ProjectFiles} from './portable-eval.ts';
import type {RhinoAsset} from '../portable-project/rhino-reference.ts';
import {decode3dm} from '../portable-project/rhino-codec.ts';
let modulePromise:Promise<any>|undefined;
export function browserRhino(){return modulePromise??=Promise.all([import('rhino3dm/rhino3dm.module.js'),import('rhino3dm/rhino3dm.wasm?url')]).then(([m,w])=>m.default({locateFile:()=>w.default}))}
const cache=new Map<string,{digest:string;asset:RhinoAsset}>();
export async function decodeAssets(files:ProjectFiles){
 const assets:Record<string,RhinoAsset>={};
 for(const [path,bytes] of Object.entries(files)){if(typeof bytes==='string'||!path.endsWith('.3dm'))continue;
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes))),n=>n.toString(16).padStart(2,'0')).join('');
 const found=cache.get(path);if(found?.digest===digest){assets[path]=found.asset;continue}
 const asset=decode3dm(await browserRhino(),path,bytes);assets[path]=asset;cache.set(path,{digest,asset})}
 return assets
}

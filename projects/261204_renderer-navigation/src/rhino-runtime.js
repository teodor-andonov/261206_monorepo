import factory from 'rhino3dm/rhino3dm.module.js';
import wasm from 'rhino3dm/rhino3dm.wasm?url';
let runtime;
export const getRhino=()=>runtime??=(factory({locateFile:()=>wasm}).catch(error=>{runtime=null;throw error;}));

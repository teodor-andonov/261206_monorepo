import factory from 'rhino3dm/rhino3dm.module.js';
import wasm from 'rhino3dm/rhino3dm.wasm?url';

let runtime;
export function getRhino() {
  return runtime ??= factory({ locateFile: () => wasm }).catch(error => {
    runtime = undefined;
    throw error;
  });
}

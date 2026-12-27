import {renderPng,type PngRenderer} from '../portable-project/publish-drawings.ts';
let wasm:Promise<typeof import('@resvg/resvg-wasm')>|undefined;
export const browserPng:PngRenderer=(drawing,font,dpi)=>renderPng(drawing,font,dpi,wasm??=Promise.all([import('@resvg/resvg-wasm'),import('@resvg/resvg-wasm/index_bg.wasm?url')]).then(async ([m,w])=>{await m.initWasm(w.default);return m}));

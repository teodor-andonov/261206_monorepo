import type {ProjectFiles} from './portable-eval.ts';
export const SMLIB_PACKAGE='@classcad/smlibwasm';
export const SMLIB_VERSION='0.6.2';
export type Smlib=typeof import('@classcad/smlibwasm');
export function declaresSmlib(files:ProjectFiles):boolean{
 const raw=files['package.json'];if(typeof raw!=='string')return false;
 let pkg;try{pkg=JSON.parse(raw)}catch{return false}
 const version=pkg?.dependencies?.[SMLIB_PACKAGE];
 if(version===undefined)return false;
 if(version!==SMLIB_VERSION)throw Error('Unsupported SMLib version; use '+SMLIB_VERSION);
 return true;
}
let loaded:Promise<Smlib>|undefined;
export async function declaredEngine(files:ProjectFiles,loader:()=>Promise<Smlib>=()=>import('@classcad/smlibwasm')):Promise<Smlib|undefined>{
 if(!declaresSmlib(files))return;
 try{
  const engine=await (loaded??=loader());
  if(engine.version!==SMLIB_VERSION)throw Error('Unexpected SMLib version '+engine.version);
  return engine;
 }catch(e){loaded=undefined;throw Error('SMLib startup failed: '+String(e))}
}

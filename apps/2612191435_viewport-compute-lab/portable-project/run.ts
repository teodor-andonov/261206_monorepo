import {collectValues} from './core.ts';
import {setRhinoAssets,type RhinoAsset} from './rhino-reference.ts';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
const directory=new URL('./assets/',import.meta.url);
if(existsSync(directory)){
 const paths=readdirSync(directory).filter(x=>/^[A-Za-z0-9_-]+\.3dm$/.test(x));
 if(paths.length){
  const {default:factory}=await import('rhino3dm').catch(()=>{throw Error('Rhino asset codec required: npm install --no-save rhino3dm@8.35.0')});
  const {decode3dm}=await import('./rhino-codec.ts'),r=await factory(),assets:Record<string,RhinoAsset>={};
  for(const path of paths)assets['assets/'+path]=decode3dm(r,'assets/'+path,readFileSync(new URL(path,directory)));
  setRhinoAssets(assets);
 }
}
const project=await import('./project.ts');
console.log(JSON.stringify(collectValues(project)));

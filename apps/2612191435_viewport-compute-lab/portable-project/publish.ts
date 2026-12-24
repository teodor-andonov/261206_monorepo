import {readFileSync,readdirSync,existsSync,mkdirSync,writeFileSync,realpathSync} from 'node:fs';
import {resolve,relative,join,isAbsolute,sep,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadProject} from './load-project.ts';
import {collectEvaluation,type ProjectFiles} from './publication-model.ts';
import {publishData,type PublicationRequest} from './publish-data.ts';
const [requestPath,destArg]=process.argv.slice(2);if(!requestPath||!destArg)throw Error('Usage: node publish.ts request.json destination');
const root=fileURLToPath(new URL('.',import.meta.url)),destination=resolve(destArg),request=JSON.parse(readFileSync(requestPath,'utf8')) as PublicationRequest;
const files:ProjectFiles={};
function scan(dir:string,prefix=''){
 for(const e of readdirSync(dir,{withFileTypes:true})){
  if(e.isSymbolicLink())continue;const name=prefix+e.name;
  if(e.isDirectory()&&/^[A-Za-z0-9_-]+$/.test(e.name)&&!['node_modules','dist','build','coverage','exports'].includes(e.name))scan(join(dir,e.name),name+'/');
  else if(e.isFile()&&name.endsWith('.ts'))files[name]=readFileSync(join(dir,e.name),'utf8');
  else if(e.isFile()&&/^assets\/[A-Za-z0-9_-]+\.3dm$/.test(name))files[name]=readFileSync(join(dir,e.name));
 }
}
scan(root);
const artifacts=await publishData(collectEvaluation(await loadProject()),files,request);
if(!artifacts.length)throw Error('No requested artifacts');
function safeDestination(target:string){
 let ancestor=target;while(!existsSync(ancestor))ancestor=dirname(ancestor);
 const actual=resolve(realpathSync(ancestor),relative(ancestor,target)),rel=relative(realpathSync(root),actual);
 if(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)&&rel.split(sep)[0]!=='exports')throw Error('Publish outside the project or in its exports folder');
}
safeDestination(destination);for(const artifact of artifacts)if(existsSync(join(destination,artifact.name)))throw Error('Output exists: '+artifact.name);
mkdirSync(destination,{recursive:true});for(const artifact of artifacts)writeFileSync(join(destination,artifact.name),artifact.data,{flag:'wx'});
console.log(JSON.stringify({revision:request.name,files:artifacts.map(x=>x.name)},null,2));

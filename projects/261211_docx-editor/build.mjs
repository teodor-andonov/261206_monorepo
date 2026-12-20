import { runtimePackages } from "../../scripts/workspace-dependencies.mjs";

import {build} from 'esbuild';
import {buildIcons} from './build-icons.mjs';
import {mkdir,readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
await mkdir('build',{recursive:true});
await build({entryPoints:['app.js'],bundle:true,format:'esm',outfile:'build/app.js',target:'es2022',legalComments:'linked',minify:true});
let html=await readFile('index.html','utf8');
html=html.replace('<link rel="stylesheet" href="./editor.css">','<link rel="stylesheet" href="./editor.css"><link rel="stylesheet" href="./app.css">');
await writeFile('build/index.html',html);
for(const name of ['editor.css','print.css','testlab-theme.css','prototype.json','manifest.webmanifest','sw.js','icon.svg'])await copyFile(name,join('build',name));
await buildIcons();
const allowed = /^(MIT|BSD-2-Clause|BSD-3-Clause|Apache-2\.0)$/;
const notices = [];
for (const [directory, pkg] of runtimePackages(process.cwd())) {
  if (!allowed.test(pkg.license ?? '')) throw Error('Unexpected runtime licence: '+pkg.name+' '+pkg.license);
  const files = (await readdir(directory, {withFileTypes:true}))
    .filter(file => file.isFile() && /^(licen[cs]e|notice|copying)(\.|$)/i.test(file.name));
  if (!files.length) throw Error('Missing runtime notice: '+pkg.name);
  for (const {name} of files) notices.push(pkg.name+' '+pkg.version+' — '+name+'\n'+await readFile(join(directory,name),'utf8'));
}
console.log('Verified runtime licences');
await writeFile('build/THIRD_PARTY_NOTICES.txt',notices.join('\n\n'));

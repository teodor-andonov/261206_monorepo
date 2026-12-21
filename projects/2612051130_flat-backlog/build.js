import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
await mkdir('build/storage',{recursive:true});
for (const file of ['index.html','model.js','sample.js','style.css','testlab-theme.css']) await copyFile(file,'build/'+file);
await copyFile('../../shared/storage/github.mjs','build/storage/github.mjs');
const source=await readFile('app.js','utf8');
await writeFile('build/app.js',source.replace('../../shared/storage/github.mjs','./storage/github.mjs'));

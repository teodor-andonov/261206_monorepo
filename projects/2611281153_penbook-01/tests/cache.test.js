import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, relative, sep } from 'node:path';

const root=fileURLToPath(new URL("../",import.meta.url));
test("offline cache version matches release, covers all reachable editor modules",async()=>{
  const pkg=JSON.parse(await readFile(resolve(root,"package.json"),"utf8"));
  const worker=await readFile(resolve(root,"sw.js"),"utf8");
  const version=/const CACHE_NAME=CACHE_PREFIX\+"([^"]+)"/.exec(worker)?.[1];
  assert.equal(version,pkg.version);
  const entries=JSON.parse(/const APP_FILES=(\[[\s\S]*?\]);/.exec(worker)[1]);
  const seen=new Set();
  async function visit(path){
    if(seen.has(path))return;seen.add(path);
    assert.ok(entries.includes(path),"missing offline asset "+path);
    const text=await readFile(resolve(root,path),"utf8");
    if(!path.endsWith(".js"))return;
    for(const m of text.matchAll(/(?:from\s+|import\s*)['"](\.[^'"]+)['"]/g)){
      const dependency=relative(root,resolve(root,dirname(path),m[1])).split(sep).join("/");
      await visit(dependency);
    }
  }
  await visit("index.html");await visit("testlab-theme.css");await visit("src/ui/app.js");
  for(const path of entries)await readFile(resolve(root,path));
  const demoFiles=["01-text-note.html","01-text-note.json","02-moodboard.html","03-architectural-sheet.html","04-paged-notebook.html","04-paged-notebook.json","05-mixed-composition.html","05-mixed-composition.json"];
  for(const name of demoFiles)assert.ok(entries.includes("demos/"+name),"missing shipped demo "+name);
});

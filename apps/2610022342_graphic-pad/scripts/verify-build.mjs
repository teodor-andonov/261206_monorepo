import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const hosted=readFileSync('dist/index.html','utf8'),portable=readFileSync('dist/graphic-pad.html','utf8');
assert(hosted.includes('src="./pwa-update.js"'));assert(!portable.includes('src="./pwa-update.js"'));
assert(hosted.slice(0,hosted.indexOf('<script')).includes('rel="manifest"'));
assert(!portable.slice(0,portable.indexOf('<script')).includes('rel="manifest"'));
assert(!hosted.includes('sourceMappingURL='));assert(!hosted.includes('src="/src/main.ts"'));
const manifest=JSON.parse(readFileSync('dist/manifest.webmanifest','utf8'));
assert.equal(manifest.id,'/261028_gaphic-pad/');assert.equal(manifest.name,'TaGraphicpad');assert.equal(manifest.short_name,'TaGraphicpad');assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./');
for(const icon of manifest.icons){if(icon.type!=='image/png')continue;const bytes=readFileSync('dist/'+icon.src),size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}
const scope='https://example.test/261028_gaphic-pad/',handlers={},stores=new Map(),deleted=[];
const caches={async open(key){if(!stores.has(key))stores.set(key,new Map());const store=stores.get(key);return {async addAll(urls){for(const url of urls)store.set(url,'cached:'+url);},async match(url){return store.get(typeof url==='string'?url:url.url);}};},async keys(){return [...stores.keys()];},async delete(key){deleted.push(key);return stores.delete(key);}};
const self={clients:{claim:async()=>{}},registration:{scope},location:{origin:'https://example.test'},addEventListener(name,handler){handlers[name]=handler;}};
const worker=readFileSync('dist/sw.js','utf8');assert(!worker.includes('__BUILD_VERSION__'));assert(!worker.slice(worker.indexOf("self.addEventListener('install'"),worker.indexOf("self.addEventListener('activate'")).includes('self.skipWaiting('));
vm.runInNewContext(worker,{self,caches,URL,fetch(){throw Error('Network offline');}});
let pending;handlers.install({waitUntil(p){pending=p;}});await pending;
stores.set('graphic-pad:'+scope+':old',new Map());stores.set('unrelated-app',new Map());
handlers.activate({waitUntil(p){pending=p;}});await pending;
assert.deepEqual(deleted,['graphic-pad:'+scope+':old']);assert(stores.has('unrelated-app'));
for(const route of ['', 'index.html']){let response;handlers.fetch({request:{method:'GET',mode:'navigate',url:scope+route},respondWith(p){response=p;}});assert.equal(await response,'cached:'+scope+'index.html');}
for(const request of [{method:'GET',mode:'navigate',url:'https://example.test/another-app/'},{method:'POST',mode:'cors',url:scope+'index.html'}]){let intercepted=false;handlers.fetch({request,respondWith(){intercepted=true;}});assert(!intercepted);}
console.log('PASS: portable/hosted separation, no source maps, scoped manifest/icons, simulated offline shell/cache isolation, no forced worker activation.');
console.log('Real browser install/update, rendering, file pickers, downloads, and performance still need browser acceptance.');

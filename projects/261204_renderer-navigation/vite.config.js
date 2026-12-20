import {createHash} from 'node:crypto';
import {defineConfig} from 'vite';

function offlineAssets(){
  return {name:'testlab-scoped-offline',generateBundle(_,bundle){
    const files=[...Object.keys(bundle).sort(),'index.html','rhino-demo.3dm'];
    const id=createHash('sha256').update(files.join('|')).digest('hex').slice(0,12);
    this.emitFile({type:'asset',fileName:'offline.js',source:`
const scope=new URL(self.registration.scope);
const prefix='testlab-renderer-navigation-';
const cacheName=prefix+${JSON.stringify(id)};
const shell=new URL('index.html',scope).href;
const precache=${JSON.stringify(files)}.map(file=>new URL(file,scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(precache))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(prefix)&&key!==cacheName).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
  const req=event.request, url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  if(req.mode==='navigate'&&(url.pathname===scope.pathname||url.pathname===new URL(shell).pathname)){
    event.respondWith(fetch(req).catch(()=>caches.open(cacheName).then(cache=>cache.match(shell))));return;
  }
  if(precache.includes(url.href))event.respondWith(caches.open(cacheName).then(cache=>cache.match(req).then(saved=>saved||fetch(req))));
});`});
  }};
}
export default defineConfig({base:'./',plugins:[offlineAssets()],build:{outDir:'build',target:'esnext',license:{fileName:'THIRD-PARTY-LICENSES.md'}},optimizeDeps:{exclude:['rhino3dm']}});

// Static code and immutable bundled demo assets only. Never cache user documents or runtime state.
// Increment alongside package.json whenever the app ships changed code.
const CACHE_PREFIX="testlab-penbook-01-app-";
const CACHE_NAME=CACHE_PREFIX+"0.1.0";
const scope=new URL(self.registration.scope);
const entry=new URL("index.html",scope).href;
const APP_FILES=[
  "index.html",
  "testlab-theme.css",
  "src/files/offline.js",
  "src/application.js",
  "src/content/editors.js",
  "src/content/markdown.js",
  "src/content/modules.js",
  "src/content/svg.js",
  "src/core/engine.js",
  "src/core/json.js",
  "src/core/model.js",
  "src/core/operations.js",
  "src/core/registry.js",
  "src/demo/fixtures.js",
  "src/demo/library.js",
  "demos/01-text-note.html",
  "demos/01-text-note.json",
  "demos/02-moodboard.html",
  "demos/03-architectural-sheet.html",
  "demos/04-paged-notebook.html",
  "demos/04-paged-notebook.json",
  "demos/05-mixed-composition.html",
  "demos/05-mixed-composition.json",
  "src/files/local.js",
  "src/formats/html.js",
  "src/formats/index.js",
  "src/formats/json.js",
  "src/formats/resources.js",
  "src/index.js",
  "src/layouts/convert.js",
  "src/layouts/model.js",
  "src/layouts/render.js",
  "src/presets/config.js",
  "src/presets/library.js",
  "src/presets/schema.js",
  "src/render/renderer.js",
  "src/render/style.js",
  "src/resources/store.js",
  "src/ui/app.js",
  "src/ui/files.js",
  "src/ui/gestures.js",
  "src/ui/inspector.js",
  "src/ui/operations.js",
  "src/ui/selection.js",
  "src/ui/session.js",
  "src/views/navigation.js"
];
const OPTIONAL_FILES=["../prototype-shell.css","../prototype-shell.js",...["house","moon","sun","github"].map(x=>"../icons/lucide/"+x+".svg")];
const paths=new Set([...APP_FILES,...OPTIONAL_FILES].map(path=>new URL(path,scope).href));
const appPaths=new Set(APP_FILES.map(path=>new URL(path,scope).href));

self.addEventListener("install",event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    try{
      await cache.addAll(APP_FILES.map(path=>new Request(new URL(path,scope),{cache:"reload"})));
      // Shared shell is injected in Testlab but absent when serving the prototype alone.
      // Optional assets must not prevent the independent application from installing.
      await Promise.allSettled(OPTIONAL_FILES.map(async path=>{
        const url=new URL(path,scope).href,response=await fetch(url,{cache:"reload"});
        if(response.ok)await cache.put(url,response);
      }));
    }catch(error){await caches.delete(CACHE_NAME);throw error;}
    // No skipWaiting: a new version becomes active naturally after old clients close.
  })());
});
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys())if(name.startsWith(CACHE_PREFIX)&&name!==CACHE_NAME)await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  if(url.origin!==scope.origin)return;
  url.search="";url.hash="";
  const nav=event.request.mode==="navigate"&&(url.href===scope.href||url.href===entry);
  const key=nav?entry:url.href;
  if(!paths.has(key))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME),cached=await cache.match(key);
    if(cached)return cached;
    // Only explicit static shell assets can enter this cache.
    // Missing required assets indicate a damaged/evicted cache; fail closed
    // rather than mixing a different deployed release into this cache.
    if(appPaths.has(key))return Response.error();
    const response=await fetch(event.request);
    if(response.ok)await cache.put(key,response.clone());
    return response;
  })());
});

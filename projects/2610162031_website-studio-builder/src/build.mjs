import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from './model.mjs';
import { collectPages } from './render.mjs';
import {publicationSettings} from './publishing.mjs';
import {inspectMedia} from '../scripts/media-budget.mjs';
import { normalizeBasePath, prefixSitePaths, prefixCssPaths } from './deploy-paths.mjs';
import {withAtomicStaticOutput} from './output-transaction.mjs';
import {publicAssetInventory} from './public-assets.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dataRoot=process.env.TA_DATA_ROOT?path.resolve(process.env.TA_DATA_ROOT):root;
const output=process.env.TA_OUTPUT_DIR?path.resolve(process.env.TA_OUTPUT_DIR):path.join(root,'dist');
const basePath=normalizeBasePath(process.env.TA_BASE_PATH || '/');
const data=validate(JSON.parse(await readFile(path.join(dataRoot,'content','site.json'),'utf8')));
const publication=publicationSettings(data,process.env);
const pages=collectPages(data,{publication});
const css=await readFile(path.join(root,'src','public.css'),'utf8');
const publicAssets=publicAssetInventory(data,pages,css);
const media=await inspectMedia({assets:publicAssets},dataRoot);
if(publication.origin&&basePath!=='/')throw Error('TA_PUBLIC_ORIGIN requires a root-domain build (TA_BASE_PATH=/)');
console.log('Media preflight: '+media.files+' assets, '+media.bytes+' bytes');
// Published CSS is independent of legacy editor chrome. Only strict grayscale print styles ship.
// Generate to a sibling directory first. An invalid or failed build cannot
// partially overwrite the previously verified static release.
await withAtomicStaticOutput(output,{projectRoot:root,dataRoot},async staging=>{
await writeFile(path.join(staging,'site.css'),prefixCssPaths(css,basePath));
for(const asset of publicAssets){
 const dest=path.join(staging,'.'+asset.src);
 await mkdir(path.dirname(dest),{recursive:true});
 await copyFile(path.join(dataRoot,'.'+asset.src),dest);
}
for(const page of pages){
  const safeRoute=page.route==='/'?'':page.route.replace(/^\/+|\/+$/g,'');
  const folder=path.join(staging,safeRoute);
  if(folder!==staging && !folder.startsWith(staging+path.sep))throw Error('Invalid build path');
  await mkdir(folder,{recursive:true});
  await writeFile(path.join(folder,'index.html'),prefixSitePaths(page.html,basePath));
}
console.log(`Built ${pages.length} static pages to dist/`);
if(publication.indexing&&publication.origin){
  const urls=pages.map(({route})=>publication.origin+route).sort();
  const sitemap='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(loc=>'  <url><loc>'+loc+'</loc></url>').join('\n')+'\n</urlset>\n';
  await writeFile(path.join(staging,'sitemap.xml'),sitemap);
  await writeFile(path.join(staging,'robots.txt'),
    'User-agent: *\nAllow: /\nSitemap: '+publication.origin+'/sitemap.xml\n');
}else{
  await writeFile(path.join(staging,'robots.txt'),'User-agent: *\nAllow: /\n');
}

await writeFile(path.join(staging,'404.html'),prefixSitePaths(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found — TA</title><link rel="stylesheet" href="/site.css"><meta name="robots" content="noindex"></head><body class="published-site"><div class="webpage"><nav class="web-nav"><a class="web-logo" href="/">TA/</a></nav><main class="web-content"><p class="b-text eyebrow">404 / PAGE NOT FOUND</p><h1 class="not-found-title">Nothing here.</h1><p>The address may have moved, or the page is still a draft.</p><p><a class="b-action" href="/">Back to the index →</a></p></main></div></body></html>`,basePath));
});

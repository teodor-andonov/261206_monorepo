import {assetSrc} from './render.mjs';
// Inventory the resolved shared-renderer output, not all files in assets/.
// This naturally includes contextual galleries, referenced components and OG images.
export function publicAssetInventory(data,pages,css=''){
 const paths=new Set();
 const urls=[];
 for(const page of pages){
  for(const match of page.html.matchAll(/\b(?:src|href|poster)="([^"]*)"/g))urls.push(match[1]);
  for(const match of page.html.matchAll(/<meta property="og:image" content="([^"]*)"/g))urls.push(match[1]);
 }
 for(const match of css.matchAll(/url\(["']?([^)'"\s]+)["']?\)/g))urls.push(match[1]);
 for(const url of urls){const local=url.replace(/^https?:\/\/[^/]+/,'');if(local.startsWith('/assets/'))paths.add(local)}
 const registered=new Map(data.assets.map(a=>[assetSrc(a),a]));
 return [...paths].sort().map(src=>{
  const asset=registered.get(src);
  if(!asset)throw Error('Public output references an unregistered asset: '+src);
  return {...asset,src};
 });
}

// Shipped, immutable demonstration files, opened through the same local-file adapter.
// These are application assets, not saved user documents.
const DEMOS=Object.freeze([
  {key:"01-text-note",title:"01 · Text note",description:"Vertical flow, Markdown, original raster and SVG.",json:true},
  {key:"02-moodboard",title:"02 · Moodboard",description:"Unbounded canvas, overlapping blocks and repeated image reference."},
  {key:"03-architectural-sheet",title:"03 · Architectural sheet",description:"Fixed grid, spans and transparent full-sheet annotation."},
  {key:"04-paged-notebook",title:"04 · Paged notebook",description:"Two fixed pages, content mode and saved page template.",json:true},
  {key:"05-mixed-composition",title:"05 · Mixed composition",description:"Nested horizontal/vertical flow, grid and freeform; shared resources.",json:true}
].map(Object.freeze));
function demoFile(key,format="html"){
  const item=DEMOS.find(d=>d.key===key);
  if(!item||!(format==="html"||(format==="json"&&item.json)))throw Error("Unknown demo file");
  const name=key+"."+format;
  return {name,url:new URL("../../demos/"+name,import.meta.url).href,mime:format==="html"?"text/html":"application/json"};
}
async function fetchDemo(key,format="html"){
  const {name,url,mime}=demoFile(key,format);
  const response=await fetch(url);
  if(!response.ok)throw Error("Demo file unavailable: "+name);
  return new File([await response.blob()],name,{type:mime});
}
export { DEMOS, demoFile, fetchDemo };

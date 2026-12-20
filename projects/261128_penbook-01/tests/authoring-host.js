const frame=document.getElementById("app"),output=document.getElementById("results");
let started=false;
function start(){
  const doc=frame.contentDocument;if(started||!doc?.documentElement.dataset.previewReady)return;
  started=true;
  const script=doc.createElement("script");script.type="module";script.src=new URL("./authoring-checks.js",location.href).href;script.onerror=()=>{output.textContent="Authoring check module failed to load";document.documentElement.dataset.authoringResult="fail";};doc.head.append(script);
}
window.addEventListener("message",e=>{
  if(e.source!==frame.contentWindow||e.origin!==location.origin||e.data?.kind!=="penbook-authoring-results")return;
  output.textContent=e.data.results.map(r=>(r.pass?"PASS ":"FAIL ")+r.name+(r.error?" — "+r.error:"")).join("\n");
  document.documentElement.dataset.authoringResult=e.data.results.every(r=>r.pass)?"pass":"fail";
});
frame.addEventListener("load",start);
if(frame.contentDocument?.documentElement.dataset.previewReady)start();
const timer=setInterval(()=>{if(started)clearInterval(timer);else start();},100);

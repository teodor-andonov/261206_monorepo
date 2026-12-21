// Inspection is intentionally common infrastructure, not UI rendering.
export function connectInspection(model,variant,files,dependencies){
 const report=()=>{if(parent!==window)parent.postMessage({type:"archbook-lab:snapshot",variant,state:model.get(),files,dependencies,dom:document.body.innerHTML.slice(0,25000)},location.origin)};
 let pending=false;const schedule=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;report()})};
 model.subscribe(schedule);window.addEventListener("message",e=>{if(e.origin!==location.origin||e.source!==parent)return;if(e.data?.type==="archbook-lab:theme"){const theme=e.data.theme==="dark"?"dark":"light";document.documentElement.dataset.theme=theme;document.documentElement.classList.toggle("dark",theme==="dark");model.patch({theme},"theme")}if(e.data?.type==="archbook-lab:inspect")report()});const theme=new URLSearchParams(location.search).get("theme")==="dark"?"dark":"light";document.documentElement.dataset.theme=theme;document.documentElement.classList.toggle("dark",theme==="dark");model.patch({theme},"theme");schedule();
}

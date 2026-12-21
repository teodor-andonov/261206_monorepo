// Register only this prototype's directory, never the shared gallery scope.
// The worker caches static code only; local documents remain ordinary files.
async function enableOffline(label,platform=globalThis){
  const sw=platform.navigator?.serviceWorker;
  if(!sw||!platform.isSecureContext||platform.top!==platform.self){if(label)label.textContent="";return null;}
  const url=new URL("./sw.js",platform.location.href);
  try{
    if(label)label.textContent="Preparing offline editor";
    const registration=await sw.register(url,{scope:new URL("./",url).href});
    const update=()=>{
      const controlled=sw.controller?.scriptURL===url.href;
      if(label)label.textContent=controlled?(registration.waiting?"Update ready · close app tabs":"Offline editor ready"):"Preparing offline editor";
      if(controlled)label?.ownerDocument.documentElement.setAttribute("data-offline-ready","true");
    };
    sw.addEventListener("controllerchange",update);
    registration.addEventListener("updatefound",()=>registration.installing?.addEventListener("statechange",update));
    update();return registration;
  }catch(error){
    const controlled=sw.controller?.scriptURL===url.href;
    if(label){label.textContent=controlled?"Offline editor ready":"Offline editor unavailable";if(controlled)label.ownerDocument.documentElement.setAttribute("data-offline-ready","true");}
    return null;
  }
}
export { enableOffline };

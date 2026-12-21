import {publicationDOM,installPublicationStyle} from './publication.js';
export function buildPrintDocument(doc){
 const content=publicationDOM(doc);content.id='printDocument';content.setAttribute('aria-hidden','true');return content;
}
export function installPrint(getDoc,notify=()=>{}){
 installPublicationStyle();
 let stage=null,snapshot=null;
 function clear(){stage?.remove();stage=null;snapshot=null}
 function prepare(){
   const doc=getDoc();if(stage&&snapshot===doc)return stage;
   clear();stage=buildPrintDocument(doc);snapshot=doc;document.body.append(stage);return stage;
 }
 window.addEventListener('beforeprint',prepare);
 window.addEventListener('afterprint',clear);
 return async()=>{try{const root=prepare();await Promise.all([...root.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));window.print()}catch(e){clear();notify(e.message||String(e))}};
}

export const escape=(s:unknown):string=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c))
export function el<K extends keyof HTMLElementTagNameMap>(tag:K,cls="",text=""):HTMLElementTagNameMap[K]{
  const node=document.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;return node
}
export function $<T extends Element=HTMLElement>(selector:string,root:ParentNode=document):T{
  const node=root.querySelector<T>(selector);if(!node)throw new Error("Missing element "+selector);return node
}
const icons:Record<string,string>={home:'<path d="m3 10 9-7 9 7v10H3zM9 20v-7h6v7"/>',folder:'<path d="M3 6h7l2 3h9v11H3z"/>',book:'<path d="M4 4h7l1 2 1-2h7v16h-7l-1 1-1-1H4zM12 6v15"/>',box:'<path d="m12 3 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8"/>',chart:'<path d="M3 3v18h18M7 15l4-4 4 2 5-6"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',up:'<path d="M6 18 18 6M6 6h12v12"/>',plus:'<path d="M12 5v14M5 12h14"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',reset:'<path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/>',grid:'<path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',back:'<path d="M19 12H5m6-6-6 6 6 6"/>'}
export const icon=(name:string)=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name]??icons.box)+'</svg>'
export const button=(text:string,action:string,kind="",i="")=>'<button type="button" class="btn '+kind+'" data-action="'+escape(action)+'">'+escape(text)+(i?icon(i):'')+'</button>'
export function download(name:string,value:string,type:string):void{
  const href=URL.createObjectURL(new Blob([value],{type}));const a=el("a");a.href=href;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000)
}

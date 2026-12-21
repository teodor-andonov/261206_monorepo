import { sanitizeSvg } from './svg.js';
import { renderMarkdown } from './markdown.js';

function element(doc,tag,props={}){
  const el=doc.createElement(tag);Object.assign(el,props);return el;
}
function field(host,label,el){
  const wrap=element(host.ownerDocument,"label",{className:"editor-field"});
  wrap.append(element(host.ownerDocument,"span",{textContent:label}),el);host.append(wrap);return el;
}
function textArea(host,label,value){
  const input=element(host.ownerDocument,"textarea",{value,spellcheck:false,rows:8});
  input.setAttribute("aria-label",label);field(host,label,input);return input;
}
function addButton(host,label,run){
  const b=element(host.ownerDocument,"button",{type:"button",textContent:label});b.onclick=run;host.append(b);return b;
}
function formatMarkdown(input,before,after=""){
  const a=input.selectionStart,b=input.selectionEnd,value=input.value;
  const selected=value.slice(a,b)||"text";
  input.setRangeText(before+selected+after,a,b,"end");
  input.setSelectionRange(a+before.length,a+before.length+selected.length);
  input.focus();
  input.dispatchEvent(new Event("input",{bubbles:true}));
}

// Editor hooks own draft inputs; shell commits/cancels one editor at a time.
function editText(host,context,services){
  const doc=host.ownerDocument,tools=element(doc,"div",{className:"editor-tools"});
  const input=textArea(host,"Markdown",context.data.markdown);
  host.prepend(tools);
  const commands=[
    {id:"text.bold",label:"Bold",run:()=>formatMarkdown(input,"**","**")},
    {id:"text.italic",label:"Italic",run:()=>formatMarkdown(input,"*","*")},
    {id:"text.heading",label:"Heading",run:()=>formatMarkdown(input,"## ")},
    {id:"text.list",label:"List item",run:()=>formatMarkdown(input,"- ")},
    {id:"text.link",label:"Link",run:()=>formatMarkdown(input,"[","](https://example.com)")}
  ];
  for(const cmd of commands){const b=addButton(tools,cmd.label,cmd.run);b.onpointerdown=e=>e.preventDefault();}
  const preview=element(doc,"div",{className:"draft-preview pb-text"});
  host.append(preview);
  function updatePreview(){preview.replaceChildren(renderMarkdown(doc,input.value));}
  updatePreview();
  const commit=()=>{if(input.value!==context.data.markdown)services.commit("Edit text",p=>{p.data.markdown=input.value;});};
  input.addEventListener("input",()=>{updatePreview();services.previewData?.({...context.data,markdown:input.value});services.changed();});
  return {commit,dirty:()=>input.value!==context.data.markdown,commands,focus:()=>input.focus()};
}
function editImage(host,context,services){
  const doc=host.ownerDocument;
  const alt=field(host,"Alt text",element(doc,"input",{value:context.data.alt}));
  const caption=field(host,"Caption",element(doc,"input",{value:context.data.caption}));
  const file=field(host,"Replace image",element(doc,"input",{type:"file",accept:"image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp"}));
  let pending=false;
  const dirty=()=>alt.value!==context.data.alt||caption.value!==context.data.caption;
  const commit=()=>{if(pending)throw Error("Image is still being read; apply or cancel after import.");if(dirty())services.commit("Edit image metadata",p=>{p.data.alt=alt.value;p.data.caption=caption.value;});};
  for(const input of [alt,caption])input.oninput=()=>services.changed();
  file.onchange=async()=>{
    const chosen=file.files?.[0];if(!chosen)return;pending=true;
    try{
      const bytes=await chosen.arrayBuffer();
      if(!services.active())return;
      services.commit("Replace image",(p,s)=>{
        p.data.resourceId=s.importResource(bytes,chosen.type);
        p.data.alt=alt.value||chosen.name;p.data.caption=caption.value;
      });
      alt.value=context.data.alt;caption.value=context.data.caption;
    }catch(e){services.error(e.message);}finally{pending=false;file.value="";services.changed();}
  };
  return {commit,dirty:()=>dirty()||pending,commands:[{id:"image.replace",label:"Replace image",run:()=>file.click()}],focus:()=>alt.focus()};
}
function editSvg(host,context,services){
  const doc=host.ownerDocument,input=textArea(host,"SVG source",context.data.svg);
  const info=element(doc,"output",{className:"editor-diagnostic"});host.append(info);
  const file=field(host,"Import SVG",element(doc,"input",{type:"file",accept:".svg,image/svg+xml"}));
  let pending=false;
  function inspect(){
    try{const safe=sanitizeSvg(doc,input.value,context.properties.fit);info.textContent=safe.removed?safe.removed+" unsupported elements/attributes omitted in rendering.":"Valid static SVG";return true;}
    catch(e){info.textContent=e.message;return false;}
  }
  input.oninput=()=>{if(inspect())services.previewData?.({...context.data,svg:input.value});services.changed();};
  file.onchange=async()=>{const chosen=file.files?.[0];if(!chosen)return;pending=true;try{const text=await chosen.text();if(!services.active())return;input.value=text;input.oninput();}catch(e){services.error(e.message);}finally{pending=false;file.value="";services.changed();}};
  inspect();
  return {commit(){if(pending)throw Error("SVG is still being read; apply or cancel after import.");if(input.value===context.data.svg)return;if(!inspect())throw Error("Invalid SVG; correct source or cancel");services.commit("Edit SVG",p=>{p.data.svg=input.value;});},
    dirty:()=>pending||input.value!==context.data.svg,commands:[{id:"svg.import",label:"Import SVG",run:()=>file.click()}],focus:()=>input.focus()};
}

export { element, field, formatMarkdown, editText, editImage, editSvg };

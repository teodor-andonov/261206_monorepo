
export const DOCX_TYPE='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const docxType={description:'Word document',accept:{[DOCX_TYPE]:['.docx']}};
const markdownType={description:'Markdown document',accept:{'text/markdown':['.md','.markdown']}};
const zipType={description:'Markdown with assets (ZIP)',accept:{'application/zip':['.zip']}};
const textType={description:'Plain text',accept:{'text/plain':['.txt']}};
const pickerTypes=[docxType,markdownType,textType];
const exportTypes={html:{description:'HTML document',accept:{'text/html':['.html']}},svg:{description:'SVG document',accept:{'image/svg+xml':['.svg']}},png:{description:'PNG image',accept:{'image/png':['.png']}}};
export function fileFormat(name){return /\.(?:md|markdown)$/i.test(name)?'md':/\.docx$/i.test(name)?'docx':/\.txt$/i.test(name)?'txt':null}
export function baseName(title){return title.trim().replace(/\.(?:docx|md|markdown|txt|zip|html|svg|png)$/i,'').replace(/[\\/:*?"<>|]/g,'_')||'Untitled'}
export function exportName(title,format='docx'){return baseName(title)+'.'+format}
export function sameBytes(a,b) {
  const x=new Uint8Array(a),y=new Uint8Array(b);
  return x.length===y.length&&x.every((v,i)=>v===y[i]);
}
export function docxName(title) {
  return (title.trim().replace(/\.docx$/i,'').replace(/[\\/:*?"<>|]/g,'_')||'Untitled')+'.docx';
}
export async function pickOpen(api=globalThis){
  if(!api.showOpenFilePicker)return null;
  const [handle]=await api.showOpenFilePicker({types:pickerTypes,multiple:false});
  return handle?{handle,file:await handle.getFile()}:null;
}
export async function pickSave(name,api=globalThis,format='docx',chooseFormat=false){
  if(!api.showSaveFilePicker)return null;
  const preferred=format==='md'?markdownType:format==='txt'?textType:format==='zip'?zipType:exportTypes[format]||docxType;
  return api.showSaveFilePicker({types:chooseFormat?[preferred,...pickerTypes.filter(t=>t!==preferred)]:[preferred],suggestedName:exportName(name,format),excludeAcceptAllOption:true});
}
export async function assertUnchanged(handle,baseline){
  const actual=await (await handle.getFile()).arrayBuffer();
  if(!sameBytes(actual,baseline))throw Error('The file changed outside this editor. Save a separate copy or reopen it.');
}
export async function writeFile(handle,blob,baseline=null){
  if(baseline!==null)await assertUnchanged(handle,baseline);
  const writable=await handle.createWritable();
  try {await writable.write(blob);await writable.close()}
  catch(error){try{await writable.abort()}catch{}throw error}
}
export async function chooseDestination(handle,original,assessment,baseline){
  if(!handle)return null;
  if(original&&(handle===original||await handle.isSameEntry(original))){
    if(!assessment.safe)throw Error('This document cannot be safely overwritten. Choose a different file for the copy.');
    await assertUnchanged(original,baseline);return baseline;
  }
  return null;
}

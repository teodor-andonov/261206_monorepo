import { createRegistry, Engine, encodeDocument, formatFromName } from '../index.js';
import { PICKER_TYPES, cancelled, suggestedName, validFileName, readLocalFile, saveToHandle, listFolder, createInFolder } from '../files/local.js';
import { element } from '../content/editors.js';

// Handles are held only in memory. No document store or persistent permissions.
class FileWorkspace{
  constructor({ui,getSession,install,canReplace,platform=globalThis}){
    this.ui=ui;this.getSession=getSession;this.install=install;this.canReplace=canReplace;this.platform=platform;
    this.folder=null;this.binding=null;this.busy=false;this.entries=[];
  }
  bind(binding=null){this.binding=binding;this.render();}
  get dirty(){const s=this.getSession();return !!s&&(s.engine.dirty||s.editor?.state?.dirty?.()||(!this.binding&&s.sampleName==="new"));}
  get canWrite(){return !!this.binding?.handle;}
  report(message){this.getSession()?.report(message);}
  async task(action){
    if(this.busy){this.report("Another file operation is in progress.");return false;}
    this.busy=true;this.render();
    try{return await action();}
    catch(error){this.report(cancelled(error)?"File operation cancelled.":error.message||String(error));return false;}
    finally{this.busy=false;this.render();}
  }
  async openDecoded(file,handle=null,{force=false}={}){
    const registry=createRegistry(),decoded=await readLocalFile(file,registry,this.ui.fileInput.ownerDocument);
    const engine=new Engine({registry,document:decoded.document,resources:decoded.resources});
    // Parse and validate first; a rejected/cancelled open cannot discard the old session.
    if(!this.canReplace(force,true)){engine.dispose();return false;}
    this.install({registry,engine},"file",{name:decoded.name,format:decoded.format,handle});
    this.report("Opened "+decoded.name+(handle?"":" · import copy; use Save as"));
    return true;
  }
  openFile(file,handle=null,options={}){return this.task(()=>this.openDecoded(file,handle,options));}
  open(){
    if(typeof this.platform.showOpenFilePicker!=="function"){
      this.ui.fileInput.value="";this.ui.fileInput.click();return;
    }
    return this.task(async()=>{
      const handles=await this.platform.showOpenFilePicker({multiple:false,types:PICKER_TYPES});
      if(!handles.length)return false;
      return this.openDecoded(await handles[0].getFile(),handles[0]);
    });
  }
  openEntry(entry){return this.task(async()=>this.openDecoded(await entry.handle.getFile(),entry.handle));}
  async commitToHandle(handle){
    const s=this.getSession();
    if(!s.finishEditor())return false;
    try{
      await saveToHandle(s.engine,s.registry,handle,this.ui.fileInput.ownerDocument);
      this.binding={handle,name:handle.name,format:formatFromName(handle.name)};
      this.report("Saved "+handle.name+(s.engine.dirty?" · newer edits remain unsaved":""));
      if(this.folder)await this.refreshFolder();
      return true;
    }finally{if(s.mode==="content")s.activateEditor();s.status();}
  }
  saveHandle(handle){return this.task(()=>this.commitToHandle(handle));}
  save(){
    if(this.binding?.handle)return this.saveHandle(this.binding.handle);
    return this.saveAs(this.binding?.format||"html");
  }
  saveAs(format="html"){
    if(typeof this.platform.showSaveFilePicker!=="function")return this.download(format);
    return this.task(async()=>{
      const s=this.getSession();
      if(!s.finishEditor())return false;
      try{
        // Invoke picker directly from the user's action, before asynchronous encoding.
        const handle=await this.platform.showSaveFilePicker({suggestedName:suggestedName(s.engine.document.title,format),types:PICKER_TYPES.filter(t=>format==="html"?t.accept["text/html"]:t.accept["application/json"])});
        return await this.commitToHandle(handle);
      }finally{if(s.mode==="content")s.activateEditor();s.status();}
    });
  }
  download(format="html"){
    return this.task(async()=>{
      const s=this.getSession();if(!s.finishEditor())return false;
      try{
        const encoded=await encodeDocument(s.engine,s.registry,format,this.ui.fileInput.ownerDocument);
        const doc=this.ui.fileInput.ownerDocument,url=URL.createObjectURL(new Blob([encoded.text],{type:encoded.mime}));
        const a=doc.createElement("a");a.href=url;a.download=suggestedName(s.engine.document.title,format);doc.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
        this.report("Download requested. Browser completion cannot be verified; original save state retained.");
        return true;
      }finally{if(s.mode==="content")s.activateEditor();s.status();}
    });
  }
  openFolder(){
    if(typeof this.platform.showDirectoryPicker!=="function"){this.report("Folder access requires a supported Chromium browser and secure origin. Individual file import/download remains available.");return false;}
    return this.task(async()=>{
      const folder=await this.platform.showDirectoryPicker({mode:"readwrite"});
      const entries=await listFolder(folder);this.folder=folder;this.entries=entries;
      this.report("Folder opened: "+folder.name);return true;
    });
  }
  async refreshFolder(){
    if(!this.folder)return;
    try{this.entries=await listFolder(this.folder);}
    catch(e){this.report("File operation completed; folder list could not refresh: "+e.message);}
    this.render();
  }
  closeFolder(){if(this.busy)return;this.folder=null;this.entries=[];this.render();}
  saveInFolder(name){
    if(!this.folder){this.report("Open a folder first.");return false;}
    const folder=this.folder;
    return this.task(async()=>{
      validFileName(name);
      const s=this.getSession();if(!s.finishEditor())return false;
      try{
        const encoded=await encodeDocument(s.engine,s.registry,formatFromName(name),this.ui.fileInput.ownerDocument);
        // Never implicitly overwrite an existing filename. Use normal Save to
        // write back to an opened handle, or Save as via the native picker.
        const handle=await createInFolder(folder,name,encoded);
        s.engine.markSaved(encoded.snapshot);
        this.binding={handle,name,format:formatFromName(name)};
        this.report("Saved "+name+(s.engine.dirty?" · newer edits remain unsaved":""));
        await this.refreshFolder();return true;
      }finally{if(s.mode==="content")s.activateEditor();s.status();}
    });
  }
  askFolderName(){
    if(!this.folder||this.busy)return false;
    const name=this.platform.prompt("New file in "+this.folder.name,suggestedName(this.getSession().engine.document.title));
    if(name!==null)return this.saveInFolder(name);
    this.report("File operation cancelled.");return false;
  }
  render(){
    const {fileLabel,folderLabel,folderList}=this.ui;
    if(!fileLabel)return;
    fileLabel.textContent=this.busy?"File operation…":this.binding?(this.binding.name+(this.binding.handle?"":" · import copy")):"No saved file";
    folderLabel.textContent=this.folder?this.folder.name:"No folder selected";
    const doc=folderList.ownerDocument;folderList.replaceChildren();
    for(const entry of this.entries){
      const b=element(doc,"button",{className:"tree-row",type:"button",textContent:entry.name,disabled:this.busy});b.title=entry.name;b.onclick=()=>this.openEntry(entry);folderList.append(b);
    }
    if(this.folder&&!this.entries.length)folderList.append(element(doc,"small",{className:"panel-note",textContent:"No HTML or JSON files"}));
  }
}
export { FileWorkspace };

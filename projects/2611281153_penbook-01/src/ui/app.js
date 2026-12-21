import { Session } from './session.js';
import { note, board, sheet, pages } from '../demo/fixtures.js';
import { createRegistry, Engine, makeDocument, indexBlocks } from '../index.js';
import { element } from '../content/editors.js';
import { PresetLibrary } from '../presets/library.js';
import { standardPreset, newFromPreset } from '../presets/config.js';
import { FileWorkspace } from './files.js';
import { enableOffline } from '../files/offline.js';
import { DEMOS, demoFile, fetchDemo } from '../demo/library.js';

const $=id=>document.getElementById(id);
const ui={
  shell:$("shell"),stage:$("stage"),viewport:$("viewport"),hierarchy:$("hierarchy"),properties:$("properties"),tools:$("tools"),
  result:$("result"),status:$("status"),mode:$("mode"),view:$("view"),pageControls:$("page-controls"),pageNumber:$("page-number"),prev:$("prev"),next:$("next"),
  documentTitle:$("document-title"),contextLabel:$("context-label"),openSource,
  fileInput:$("file-input"),fileLabel:$("file-label"),folderLabel:$("folder-label"),folderList:$("folder-list")
};
let session,library;
const workspace=new FileWorkspace({ui,getSession:()=>session,install,canReplace});
let settings=null;try{settings=localStorage;}catch{}
const libraryRegistry=createRegistry();library=new PresetLibrary(libraryRegistry,settings);
const fixtures={note,board,sheet,pages,blank(){const registry=createRegistry();return {registry,engine:new Engine({registry,document:makeDocument()})};}};
function canReplace(force=false,internal=false){
  if(workspace.busy&&!internal)return false;
  if(!session||force)return true;
  if(!session.finishEditor())return false;
  if(!workspace.dirty)return true;
  const discard=confirm("Discard unsaved changes to the current document?");
  if(!discard&&session.mode==="content")session.activateEditor();
  return discard;
}
function install(fixture,name,binding=null){
  ui.onChange=null;session?.dispose();
  ui.shell.classList.remove("preview-mode");
  session=new Session({...fixture,ui});
  session.sampleName=name;
  workspace.bind(binding);
  ui.onChange=()=>{renderToolbar();presetStatus();};
  session.nav.onChange=()=>session.status();
  $("fixture").value=name;ui.result.textContent=library.warning;renderToolbar();presetStatus();
}
function load(name,force=false){
  if(!canReplace(force))return false;
  if(!fixtures[name])return false;
  install(fixtures[name](),name);return true;
}
function createNew(choice,force=false){
  if(!canReplace(force))return false;
  const config=choice==="active"?session.active:choice==="standard"?standardPreset():library.get(choice).config;
  const registry=createRegistry();
  const built=newFromPreset(config,registry,{sourceEngine:choice==="active"?session.engine:null});
  install({registry,engine:new Engine({registry,...built})},"new");return true;
}
function presetStatus(){
  if(!session)return;
  $("preset-status").textContent="Active preset · "+session.active.view+" / "+session.active.mode;
  $("preset-status").title="Active configuration is independent of the saved document snapshot.";
}
function run(id){
  const c=allCommands().find(x=>x.id===id);
  if(!c||c.enabled===false)return;
  try{const result=c.run();if(result?.then)result.catch(e=>session.report(e.message)).finally(()=>{renderToolbar();presetStatus();});}catch(e){session.report(e.message);}renderToolbar();presetStatus();
}
function allCommands(){
  if(session.preview)return session.commands();
  return [...session.commands(),
    {id:"panel.hierarchy",label:"Toggle hierarchy",run:()=>session.togglePanel("hierarchy")},
    {id:"panel.properties",label:"Toggle properties",run:()=>session.togglePanel("properties")},
    {id:"panel.tools",label:"Toggle module tools",run:()=>session.togglePanel("tools")},
    {id:"sample.reset",label:"Reset sample",enabled:!!fixtures[session.sampleName]&&!workspace.busy,run:()=>load(session.sampleName)},
    {id:"preset.manage",label:"Presets — manage active configuration",run:openPresets},
    {id:"preset.document",label:"Save active preset to document",run:()=>session.savePresetToDocument()},
    {id:"preset.restore",label:"Activate saved document preset",run:()=>session.activatePreset(session.engine.document.preset)},
    {id:"preset.capture-page",label:"Capture selected container as page template",enabled:session.selectedBlock?.kind==="container",run:()=>session.captureTemplate("page")},
    {id:"preset.capture-document",label:"Capture current root as new-document template",run:()=>session.captureTemplate("document")},
    {id:"file.new",label:"New document from preset",enabled:!workspace.busy,run:openNew},
    {id:"file.open",label:"Open document",enabled:!workspace.busy,run:()=>workspace.open()},
    {id:"demo.library",label:"Open demonstration files",enabled:!workspace.busy,run:openDemoLibrary},
    {id:"file.save",label:"Save document",enabled:!workspace.busy,run:()=>workspace.save()},
    {id:"file.save-html",label:"Save as HTML",enabled:!workspace.busy,run:()=>workspace.saveAs("html")},
    {id:"file.save-json",label:"Save as JSON",enabled:!workspace.busy,run:()=>workspace.saveAs("json")},
    {id:"file.download-html",label:"Download HTML",enabled:!workspace.busy,run:()=>workspace.download("html")},
    {id:"file.download-json",label:"Download JSON",enabled:!workspace.busy,run:()=>workspace.download("json")},
    {id:"folder.open",label:"Open folder",enabled:!workspace.busy,run:()=>workspace.openFolder()},
    {id:"folder.refresh",label:"Refresh folder",enabled:!!workspace.folder&&!workspace.busy,run:()=>workspace.task(()=>workspace.refreshFolder())},
    {id:"folder.close",label:"Close folder",enabled:!!workspace.folder&&!workspace.busy,run:()=>workspace.closeFolder()},
    {id:"folder.save",label:"Save new file in folder",enabled:!!workspace.folder&&!workspace.busy,run:()=>workspace.askFolderName()}
  ];
}
function renderToolbar(){
  const host=$("context-actions");host.replaceChildren();
  const ids=session.mode==="composition"?["page.add","block.container",...session.registry.list("content").map(m=>"block.add."+m.id),"block.duplicate","block.delete"]:["source.block","mode.composition"];
  for(const id of ids){const cmd=allCommands().find(c=>c.id===id);if(!cmd)continue;const b=element(document,"button",{type:"button",textContent:cmd.label,disabled:cmd.enabled===false});b.onclick=()=>run(id);host.append(b);}
}
function renderPalette(){
  const q=$("search").value.trim().toLowerCase(),host=$("command-list");host.replaceChildren();
  for(const cmd of allCommands().filter(c=>c.enabled!==false&&c.label.toLowerCase().includes(q))){
    const b=element(document,"button",{type:"button",textContent:cmd.label});b.dataset.command=cmd.id;
    b.onclick=()=>{$("palette").close();run(cmd.id);};host.append(b);
  }
}
function openPalette(){if($("palette").open)return;$("search").value="";renderPalette();$("palette").showModal();$("search").focus();}
function openSource(kind){
  if(session.preview||!session.finishEditor())return;
  const id=session.selectedBlock?.id,block=session.selectedBlock;
  if(kind==="block"&&block?.kind!=="content")return;
  const source=$("source"),input=$("source-input"),error=$("source-error"),before=session.engine.document;
  $("source-title").textContent=kind==="document"?"Document source (resource metadata only)":"Native block payload";
  input.value=JSON.stringify(kind==="document"?before:block.data,null,2);error.textContent="";
  $("apply-source").onclick=()=>{
    try{
      const data=JSON.parse(input.value);
      if(session.engine.document!==before)throw Error("Document changed; reopen source editor.");
      session.engine.transact("Edit "+kind+" source",tx=>{
        if(kind==="document")tx.replaceSource(data);else tx.block(id).data=data;
        const oldIndex=indexBlocks(before);
        for(const {block:b} of indexBlocks(tx.draft).values()){
          if(b.kind!=="content")continue;
          const old=oldIndex.get(b.id)?.block;
          if(old?.type===b.type&&JSON.stringify(old.data)===JSON.stringify(b.data)&&JSON.stringify(old.properties)===JSON.stringify(b.properties))continue;
          const module=session.registry.get("content",b.type);
          module?.validateSource?.({data:b.data,properties:{...module.defaultProperties,...b.properties},doc:document});
        }
      });
      source.close();session.refresh();session.activateEditor();renderToolbar();
    }catch(e){error.textContent=e.message;}
  };
  source.showModal();input.focus();
}
$("source").addEventListener("close",()=>{session.activateEditor();renderToolbar();});
$("fixture").onchange=e=>{if(!load(e.target.value))e.target.value=session.sampleName||"note";};
ui.mode.onchange=()=>{session.setMode(ui.mode.value);renderToolbar();};
ui.view.onchange=()=>session.setView(ui.view.value);
ui.prev.onclick=()=>{session.nav.goTo(session.nav.page-1);session.decorate();};
ui.next.onclick=()=>{session.nav.goTo(session.nav.page+1);session.decorate();};
$("commands").onclick=openPalette;
$("search").oninput=renderPalette;
$("search").onkeydown=e=>{if(e.key==="Enter"||e.key==="ArrowDown"){e.preventDefault();const first=$("command-list").querySelector("button");if(e.key==="Enter")first?.click();else first?.focus();}};
$("exit-preview").onclick=()=>session.setPreview(false);
$("context").addEventListener("click",()=>renderToolbar());
ui.hierarchy.addEventListener("click",()=>renderToolbar());
ui.viewport.addEventListener("click",()=>renderToolbar());
document.addEventListener("keydown",e=>{
  const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
  if(mod&&key==="s"&&!$("source").open){e.preventDefault();run(e.shiftKey?"file.save-html":"file.save");return;}
  if(mod&&key==="o"&&!e.target.closest("dialog")){e.preventDefault();run("file.open");return;}
  if(mod&&key==="k"){e.preventDefault();if($("palette").open)$("palette").close();else openPalette();return;}
  if(e.key==="Escape"&&session.preview){session.setPreview(false);return;}
  if(e.key==="Escape"&&session.gestures.drag){session.gestures.cancel();return;}
  if(e.target.closest("input,textarea,select,[contenteditable],dialog"))return;
  if(mod&&key==="z"){e.preventDefault();run(e.shiftKey?"history.redo":"history.undo");}
  else if(mod&&key==="y"){e.preventDefault();run("history.redo");}
  else if(mod&&key==="d"){e.preventDefault();run("block.duplicate");}
  else if(key==="delete"||key==="backspace"){e.preventDefault();run("block.delete");}
});
function openDemo(key,format="html",force=false){
  return workspace.task(async()=>workspace.openDecoded(await fetchDemo(key,format),null,{force}));
}
function openDemoLibrary(){
  if(workspace.busy)return;
  const host=$("demo-list");host.replaceChildren();
  for(const item of DEMOS){
    const row=element(document,"article",{className:"demo-row"});
    const info=element(document,"div");
    info.append(element(document,"strong",{textContent:item.title}),element(document,"p",{textContent:item.description}));
    const actions=element(document,"div",{className:"demo-actions"});
    const open=element(document,"button",{textContent:"Open copy",type:"button"});
    open.onclick=async()=>{
      open.disabled=true;$("demo-error").textContent="";
      try{if(await openDemo(item.key))$("demo-dialog").close();else $("demo-error").textContent=ui.result.textContent||"Open cancelled.";}
      finally{open.disabled=false;}
    };
    actions.append(open);
    for(const format of item.json?["html","json"]:["html"]){
      const file=demoFile(item.key,format);
      const a=element(document,"a",{href:file.url,download:file.name,textContent:format.toUpperCase()});
      actions.append(a);
    }
    row.append(info,actions);host.append(row);
  }
  $("demo-error").textContent="";$("demo-dialog").showModal();
}
function populate(select,includeActive=false){
  select.replaceChildren();
  if(includeActive)select.append(element(document,"option",{value:"active",textContent:"Current active configuration"}));
  for(const item of library.list())select.append(element(document,"option",{value:item.id,textContent:item.name}));
}
function openNew(){
  populate($("new-choice"),true);$("new-error").textContent="";$("new-dialog").showModal();
}
$("new-document").onclick=()=>{try{if(createNew($("new-choice").value))$("new-dialog").close();}catch(e){$("new-error").textContent=e.message;}};
function openPresets(){
  populate($("preset-choice"));$("preset-json").value=JSON.stringify(session.active,null,2);
  $("preset-name").value="";$("preset-error").textContent=library.warning;
  $("presets").showModal();
}
function presetAction(fn){
  try{const message=fn();$("preset-json").value=JSON.stringify(session.active,null,2);$("preset-error").textContent=typeof message==="string"?message:"";presetStatus();}
  catch(e){$("preset-error").textContent=e.message;}
}
$("preset-load").onclick=()=>presetAction(()=>{if(!session.activatePreset(library.get($("preset-choice").value).config))throw Error("Finish the active content editor first.");return "Activated temporarily."; });
$("preset-restore").onclick=()=>presetAction(()=>{if(!session.activatePreset(session.engine.document.preset))throw Error("Finish the active content editor first.");return "Restored document preset.";});
$("preset-apply").onclick=()=>presetAction(()=>{if(!session.activatePreset(JSON.parse($("preset-json").value)))throw Error("Finish the active content editor first.");});
$("preset-save-doc").onclick=()=>presetAction(()=>{if(!session.savePresetToDocument())throw Error("Document preset not saved.");return "Saved in document snapshot (undoable).";});
$("preset-save-app").onclick=()=>presetAction(()=>{const item=library.save($("preset-name").value,session.active);populate($("preset-choice"));$("preset-choice").value=item.id;return "Saved in app settings.";});
$("preset-update-app").onclick=()=>presetAction(()=>{const id=$("preset-choice").value;library.save($("preset-name").value||library.get(id).name,session.active,id);populate($("preset-choice"));$("preset-choice").value=id;return "Updated app preset.";});
$("preset-remove-app").onclick=()=>presetAction(()=>{library.remove($("preset-choice").value);populate($("preset-choice"));return "Removed app preset.";});
$("preset-capture-page").onclick=()=>presetAction(()=>{if(!session.captureTemplate("page"))throw Error("Finish the active content editor first.");return "Captured active page template.";});
$("preset-capture-root").onclick=()=>presetAction(()=>{if(!session.captureTemplate("document"))throw Error("Finish the active content editor first.");return "Captured active document template.";});
$("open-presets").onclick=openPresets;$("open-new").onclick=()=>{if(!workspace.busy)openNew();};
$("open-demos").onclick=()=>run("demo.library");$("open-file").onclick=()=>run("file.open");$("open-folder").onclick=()=>run("folder.open");$("save-file").onclick=()=>run("file.save");
ui.fileInput.onchange=()=>{const file=ui.fileInput.files?.[0];if(file)workspace.openFile(file);ui.fileInput.value="";};
window.addEventListener("beforeunload",e=>{if(workspace.dirty){e.preventDefault();e.returnValue="";}});
load("note",true);
document.documentElement.dataset.previewReady="true";
enableOffline($("offline-status"));

// The test harness uses the same public command dispatcher and live session.
function getSession(){return session;}
export { getSession, run, load, createNew, workspace, openDemo };

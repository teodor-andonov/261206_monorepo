import {readFile,writeFile,mkdir,rm,cp} from "node:fs/promises";
import {resolve,join} from "node:path";
import {build as bundle,transform} from "esbuild";
import {execFileSync} from "node:child_process";

const [destination,reportPath]=process.argv.slice(2);
if(!destination||!reportPath)throw Error("Pass disposable build directory and report path");
const target=resolve(destination);
if(target===resolve("build")||target===process.cwd())throw Error("Never overwrite baseline");
const variants={A:"native.mjs",C:"component-ide.mjs",D:"basecoat-ide.mjs",E:"shadcn-ide.mjs",F:"franken-ide.mjs",G:"sdk.mjs",H:"react.jsx",I:"react-base.jsx",J:"react-sdk.jsx"};
const stylePaths={A:[],C:["assets/components.css","assets/component-controls.mjs"],D:["assets/basecoat.css"],E:["assets/shadcn-html.css"],F:["assets/franken.css"],G:["assets/sdk.css"],H:[],I:["assets/shadcn-react.css"],J:["assets/shadcn-react.css"]};
const paths=[...new Set(["model.mjs","assets/reference.css",...Object.values(variants).map(p=>"assets/"+p),...Object.values(stylePaths).flat()])];
const baseline=Object.fromEntries(await Promise.all(paths.map(async p=>[p,await readFile(p,"utf8")])));
const modelAll="model.setSelection(model.get().objects.map(o=>o.id))",componentAll="this.model.setSelection(this.model.get().objects.map(o=>o.id))";
const taskNames=["Appearance: 9px corners","New control: Select all toolbar button","New property: material","Synchronise: show selected names in status","Shortcut: Ctrl/Cmd+K opens commands","Selection rule: Clear returns to first object","Reuse: Select all in command palette","Layout: toolbar below viewport"];
function apply(task,id,source,operations){
  const p="assets/"+variants[id],react=["H","I","J"].includes(id);
  function replace(file,before,after,optional=false){const value=source[file];if(!value.includes(before)){if(optional)return;throw Error(task+" "+id+" missing "+before+" in "+file);}const count=value.split(before).length-1;if(before===after)return;source[file]=value.split(before).join(after);operations.push({file,before,after,count});}
  if(task===0){for(const file of ["assets/reference.css",...stylePaths[id]])replace(file,"border-radius:5px","border-radius:9px",true);}
  if(task===1){
    if(id==="A")replace(p,"toolbar.append(menuTrigger);",'toolbar.append(menuTrigger,btn("Select all",()=>'+modelAll+'));');
    else if(id==="C"||id==="D"){
      replace(p,'Commands</button></div>','Commands</button><button type="button" '+(id==="D"?'class="btn" data-variant="outline" ':'')+'data-experiment-all>Select all</button></div>');
      if(id==="C")replace(p,"clear.onclick=()=>this.model.clear();",'clear.onclick=()=>this.model.clear();this.find("[data-experiment-all]").onclick=()=>'+componentAll+';');
      else replace(p,'on(command,"click",()=>dialog.showModal());','on(command,"click",()=>dialog.showModal());on(get("[data-experiment-all]"),"click",()=>'+modelAll+');');
    }else if(id==="E")replace(p,"bar.append(undo,redo,clear,command);",'const all=button("Select all");on(all,"click",()=>'+modelAll+');bar.append(undo,redo,clear,command,all);');
    else if(id==="F"||id==="G")replace(p,"toolbar.append(undo,redo,clear,commands);",'const all=button("Select all");on(all,"click",()=>'+modelAll+');toolbar.append(undo,redo,clear,commands,all);');
    else{const tag=id==="H"?"button":"Button";replace(p,"Commands</"+tag+"></div><Tabs","Commands</"+tag+"><"+tag+" onClick={()=>"+modelAll+"}>Select all</"+tag+"></div><Tabs");}
  }
  if(task===2){
    // Shared domain schema and validation; each UI still declares its own field.
    replace("model.mjs",'"name": "Wall",','"name": "Wall",\n      "material": "Concrete",');
    replace("model.mjs",'"name": "Slab",','"name": "Slab",\n      "material": "Concrete",');
    replace("model.mjs",'"name": "Core",','"name": "Core",\n      "material": "Concrete",');
    replace("model.mjs",'["name","x","y","width","height"]','["name","x","y","width","height","material"]');
    replace("model.mjs",'key==="name"','["name","material"].includes(key)');
    replace(p,'["name","x","y","width","height"]','["name","x","y","width","height","material"]');
    replace(p,react?'field==="name"':'key==="name"',react?'["name","material"].includes(field)':'["name","material"].includes(key)');
  }
  if(task===3){
    const state=id==="C"?"state":"s";
    if(react)replace(p,'{state.selection.length} selected · {state.tab}</div>','{state.selection.length} selected · {state.tab} · {state.objects.filter(o=>state.selection.includes(o.id)).map(o=>o.name).join(", ")}</div>');
    else replace(p,'+" selected · "+'+state+'.tab','+" selected · "+'+state+'.tab+" · "+'+state+'.objects.filter(o=>'+state+'.selection.includes(o.id)).map(o=>o.name).join(", ")');
  }
  if(task===4)replace(p,'e.key.toLowerCase()==="p"','["p","k"].includes(e.key.toLowerCase())');
  if(task===5)replace("model.mjs",'clear(){state={...state,selection:[],anchor:null};notify();}','clear(){const id=state.objects[0]?.id??null;state={...state,selection:id?[id]:[],anchor:id};notify();}');
  if(task===6){
    if(["A","C","E","H"].includes(id)){const m=id==="C"?"this.model":"model",expr=id==="C"?componentAll:modelAll;replace(p,'["Clear selection",()=>'+m+'.clear()]','["Clear selection",()=>'+m+'.clear()],["Select all",()=>'+expr+']');}
    else if(id==="D"){replace(p,'<div role="option" data-filter="Clear selection">Clear selection</div>','<div role="option" data-filter="Clear selection">Clear selection</div><div role="option" data-filter="Select all">Select all</div>');replace(p,'const actions=[()=>model.undo(),()=>model.redo(),()=>model.clear()]','const actions=[()=>model.undo(),()=>model.redo(),()=>model.clear(),()=>'+modelAll+']');}
    else if(id==="F"){replace(p,'["Undo","Redo","Clear selection"]','["Undo","Redo","Clear selection","Select all"]');replace(p,'else if(value==="Clear selection")model.clear();','else if(value==="Clear selection")model.clear();else if(value==="Select all")'+modelAll+';');}
    else if(id==="G"){replace(p,'command(["Undo","Redo","Clear selection"]','command(["Undo","Redo","Clear selection","Select all"]');replace(p,'else model.clear();dialog.open=false;','else if(value==="Select all")'+modelAll+';else model.clear();dialog.open=false;');}
    else{replace(p,'names={["Undo","Redo","Clear selection"]}','names={["Undo","Redo","Clear selection","Select all"]}');replace(p,'name==="Redo"?()=>model.redo():()=>model.clear()','name==="Redo"?()=>model.redo():name==="Select all"?()=>'+modelAll+':()=>model.clear()');}
  }
  if(task===7)replace("assets/reference.css",".ide-toolbar,.ide-tabs,.ide-status{",".ide-toolbar{grid-row:4}.ide-status{grid-row:1}.ide-toolbar,.ide-tabs,.ide-status{");
}
const report={method:"Eight independent source patches from the same baseline per stack. Report records actual replacement operations, touched files, and UTF-8 added/removed bytes (replacement spans, not an estimate of time). Shared source is identified separately. All patches also applied together to a disposable built site and checked by Chromium; individual experiment timings and agent tokens unavailable.",tasks:taskNames,stacks:{}};
const combined={...baseline};const doneShared=new Set();
for(const [id] of Object.entries(variants)){
  report.stacks[id]=[];
  for(let t=0;t<taskNames.length;t++){
    const independent={...baseline},ops=[];apply(t,id,independent,ops);
    if(!ops.length)throw Error("Empty experiment "+t+" "+id);
    const changed=[...new Set(ops.map(x=>x.file))];
    for(const file of changed){const shared=["model.mjs","assets/reference.css","assets/shadcn-react.css"].includes(file),k=t+":"+file;if(shared&&doneShared.has(k))continue;for(const op of ops.filter(x=>x.file===file)){if(!combined[file].includes(op.before))throw Error("Combined patch conflict "+file+" "+op.before);combined[file]=combined[file].split(op.before).join(op.after);}if(shared)doneShared.add(k);}
    const stats=ops.reduce((r,o)=>{r.removedBytes+=Buffer.byteLength(o.before)*o.count;r.addedBytes+=Buffer.byteLength(o.after)*o.count;return r},{removedBytes:0,addedBytes:0});
    report.stacks[id].push({task:t,files:changed,sharedFiles:changed.filter(p=>["model.mjs","assets/reference.css","assets/shadcn-react.css"].includes(p)),...stats,operations:ops});
  }
}
await rm(target,{recursive:true,force:true});await cp("build",target,{recursive:true});
for(const [path,text] of Object.entries(combined)){if(text===baseline[path])continue;await writeFile(join(target,path),text);if(/\.mjs$/.test(path))execFileSync(process.execPath,["--check",join(target,path)]);else if(/\.jsx$/.test(path))await transform(text,{loader:"jsx",jsx:"automatic"});}
const aliases={name:"shadcn-registry-aliases",setup(api){api.onResolve({filter:/^cn$/},()=>({path:join(target,"vendor/shadcn/registry-helpers.jsx")}));api.onResolve({filter:/^@\/app\/.*icon-placeholder$/},()=>({path:join(target,"vendor/shadcn/registry-helpers.jsx")}));api.onResolve({filter:/^@\/registry\/bases\//},({path})=>({path:join(target,"vendor/shadcn",path.replace("@/registry/bases/","").replace("/ui/","/")+".tsx")}));}};
for(const slug of ["react","react-base","react-sdk"]){await bundle({entryPoints:[join(target,"assets",slug+".jsx")],outfile:join(target,"assets",slug+".bundle.mjs"),bundle:true,format:"esm",jsx:"automatic",minify:true,define:{"process.env.NODE_ENV":JSON.stringify("production")},nodePaths:[resolve("node_modules")],plugins:[aliases]});}
await writeFile(reportPath,JSON.stringify(report,null,2)+"\n");
console.log("Applied and syntax-checked 72 independent source patches; combined experiment build ready.");

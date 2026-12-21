import { invariant, record, own, assertJson, copyJson } from '../core/json.js';

// The same JSON structure is used for library, active state and document snapshots.
// The Stage 01 minimal view/mode snapshot is still valid.
const PANEL_KEYS=["hierarchy","properties","tools"];
function validatePresetShape(preset,registry){
  assertJson(preset);record(preset,"preset");
  registry.require("view",preset.view).validate?.(preset,"preset");
  invariant(["composition","content"].includes(preset.mode),"preset.mode","unsupported editing mode");
  if(own(preset,"panels")){
    record(preset.panels,"preset.panels");
    for(const k of PANEL_KEYS)invariant(typeof preset.panels[k]==="boolean","preset.panels."+k,"expected boolean");
  }
  if(own(preset,"defaults")){
    record(preset.defaults,"preset.defaults");
    const d=preset.defaults;
    for(const key of Object.keys(d))invariant(["container","content"].includes(key),"preset.defaults."+key,"unsupported defaults category");
    if(own(d,"container")){
      record(d.container,"preset.defaults.container");
      for(const key of Object.keys(d.container))invariant(["layout","extent","appearance","common"].includes(key),"preset.defaults.container."+key,"unsupported default");
    }
    if(own(d,"content")){
      record(d.content,"preset.defaults.content");
      for(const [type,value] of Object.entries(d.content)){
        registry.require("content",type);record(value,"preset.defaults.content."+type);
        for(const key of Object.keys(value))invariant(["properties","common","size"].includes(key),"preset.defaults.content."+type+"."+key,"unsupported default");
      }
    }
  }
  if(own(preset,"templates")){
    record(preset.templates,"preset.templates");
    for(const key of Object.keys(preset.templates))invariant(["document","page"].includes(key),"preset.templates."+key,"unsupported template");
    for(const key of ["document","page"]){
      if(!own(preset.templates,key)||preset.templates[key]===null)continue;
      const root=preset.templates[key];
      invariant(root?.kind==="container","preset.templates."+key,"expected container subtree");
      invariant(root.placement===null,"preset.templates."+key,"template root placement must be null");
      if(key==="page")invariant(root.extent?.x?.mode==="fixed"&&root.extent?.y?.mode==="fixed","preset.templates.page","page requires fixed extents");
    }
  }
}
function completePreset(value,standard){
  const p=copyJson(value);
  return copyJson({...standard,...p,panels:{...standard.panels,...p.panels},defaults:{...standard.defaults,...p.defaults},templates:{...standard.templates,...p.templates}});
}

export { PANEL_KEYS, validatePresetShape, completePreset };

import { element, field } from '../content/editors.js';
import { convertLayout, changeExtent } from '../layouts/convert.js';

function section(host,title){
  const doc=host.ownerDocument,s=element(doc,"section",{className:"property-group"});
  s.append(element(doc,"h3",{textContent:title}));host.append(s);return s;
}
function input(host,label,value,change,opts={}){
  const doc=host.ownerDocument,el=element(doc,opts.options?"select":"input");
  if(opts.options){
    for(const v of opts.options){const item=element(doc,"option",{value:String(v),textContent:String(v)});el.append(item);}el.value=String(value);
  }else{
    el.type=opts.type||"text";
    if(el.type==="checkbox")el.checked=!!value;else el.value=value??"";
    if(opts.min!==undefined)el.min=opts.min;if(opts.max!==undefined)el.max=opts.max;if(opts.step!==undefined)el.step=opts.step;
  }
  el.onchange=()=>change(el.type==="checkbox"?el.checked:el.type==="number"?el.valueAsNumber:el.value);
  el.disabled=!!opts.disabled;
  el.setAttribute("aria-label",label);
  field(host,label,el);return el;
}
function renderInspector(host,session){
  host.replaceChildren();
  const block=session.selectedBlock;
  if(!block){host.textContent="Select a block to inspect its properties.";return;}
  const doc=host.ownerDocument,locked=session.selection.locked;
  const edit=(label,fn)=>value=>session.change(label,tx=>fn(tx.block(block.id),value,tx));
  const add=(group,label,value,fn,opts={})=>input(group,label,value,edit(label,fn),{...opts,disabled:locked||opts.disabled});
  const common=section(host,"Block");
  common.append(element(doc,"small",{textContent:block.kind==="container"?"Container · "+block.layout.type:block.type+" · "+block.id}));
  add(common,"Name",block.common.name||"", (b,v)=>b.common.name=v);
  add(common,"Visible",block.common.visible!==false,(b,v)=>b.common.visible=v,{type:"checkbox"});
  // Unlock is deliberately available for the selected block.
  input(common,"Locked",!!block.common.locked,edit("Lock block",(b,v)=>b.common.locked=v),{type:"checkbox"});
  if(session.selection.ids.length>1)common.append(element(doc,"small",{textContent:"Properties apply to the primary selection."}));
  if(block.placement){
    const p=section(host,"Placement"),pos=block.placement,parent=session.selection.index.get(block.id).parent;
    add(p,"Draw order",pos.drawOrder,(b,v)=>b.placement.drawOrder=v,{type:"number",step:1});
    for(const [key,label] of [["x","Width"],["y","Height"]]){
      add(p,label+" sizing",pos.size[key].mode,(b,v)=>b.placement.size[key]=v==="fixed"?{mode:v,value:session.renderer.node(block.id)?.[key==="x"?"offsetWidth":"offsetHeight"]||100}:{mode:v},{options:["fixed","fit","fill"]});
      if(pos.size[key].mode==="fixed")add(p,label,pos.size[key].value,(b,v)=>b.placement.size[key].value=v,{type:"number",min:1,step:"any"});
    }
    if(parent.layout.type==="freeform"){
      const free=pos.byLayout.freeform;
      for(const [key,label] of [["x","X"],["y","Y"],["rotation","Rotation"]])add(p,label,free[key]||0,(b,v)=>b.placement.byLayout.freeform[key]=v,{type:"number",step:"any"});
    }
    if(parent.layout.type==="grid"){
      for(const key of ["column","row","columnSpan","rowSpan"])add(p,key,pos.byLayout.grid[key],(b,v)=>b.placement.byLayout.grid[key]=v,{type:"number",min:1,step:1});
    }
    const targets=[...session.selection.index.values()].filter(e=>e.block.kind==="container"&&e.block.id!==block.id&&!session.selection.ids.includes(e.block.id));
    const destination=element(doc,"select");destination.setAttribute("aria-label","Move to container");
    for(const e of targets){let o=element(doc,"option",{value:e.block.id,textContent:e.block.common.name||e.block.id});destination.append(o);}
    destination.value=parent.id;destination.disabled=locked;
    destination.onchange=()=>session.reparent(destination.value);
    field(p,"Move to container",destination);
  }
  if(block.kind==="container"){
    const layout=section(host,"Layout");
    input(layout,"Layout",block.layout.type,v=>session.convert(block.id,v),{options:session.registry.list("layout").map(x=>x.id),disabled:locked});
    if(block.layout.type==="flow")add(layout,"Direction",block.layout.direction,(b,v)=>b.layout.direction=v,{options:["horizontal","vertical"]});
    if(block.layout.type==="grid")for(const key of ["columns","rows"])add(layout,key,block.layout[key],(b,v)=>b.layout[key]=v,{type:"number",min:1,step:1});
    for(const key of ["gap","padding"])add(layout,key,block.layout[key]||0,(b,v)=>b.layout[key]=v,{type:"number",min:0,step:"any"});
    add(layout,"Alignment",block.layout.align||"start",(b,v)=>b.layout.align=v,{options:["start","center","end","stretch"]});
    const extent=section(host,"Extent");
    for(const [key,label] of [["x","Width"],["y","Height"]]){
      const a=block.extent[key],modes=["fixed","auto","available",...(session.registry.require("layout",block.layout.type).supportsUnbounded?["unbounded"]:[])];
      add(extent,label+" extent",a.mode,(b,v)=>b.extent[key]=v==="fixed"?{mode:v,value:session.renderer.contentNode(block.id)?.[key==="x"?"offsetWidth":"offsetHeight"]||200}:{mode:v},{options:modes});
      if(a.mode==="fixed")add(extent,label,a.value,(b,v)=>b.extent[key].value=v,{type:"number",min:1,step:"any"});
    }
    const appearance=section(host,"Appearance");
    add(appearance,"Background",block.appearance.background||"",(b,v)=>b.appearance.background=v);
    add(appearance,"Border",block.appearance.border||"",(b,v)=>b.appearance.border=v);
    add(appearance,"Clip content",!!block.appearance.clip,(b,v)=>b.appearance.clip=v,{type:"checkbox"});
  }else{
    const module=session.registry.get("content",block.type),group=section(host,"Content properties");
    const effective=session.engine.properties(block.id);
    for(const [key,decl] of Object.entries(module?.properties||{})){
      const opts=decl.type==="enum"?{options:decl.options}:decl.type==="number"?{type:"number",min:decl.min,max:decl.max,step:"any"}:decl.type==="boolean"?{type:"checkbox"}:{};
      add(group,decl.label||key,effective[key],(b,v)=>b.properties[key]=v,opts);
    }
  }
}

export { renderInspector };

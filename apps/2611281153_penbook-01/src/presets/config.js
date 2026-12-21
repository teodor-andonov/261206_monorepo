import { invariant, copyJson, snapshot, freshId, uniqueId } from '../core/json.js';
import { makeContainer, makeContent, makeDocument, walk, indexBlocks, moduleReferences, validateDocument } from '../core/model.js';
import { ResourceStore } from '../resources/store.js';
import { completePreset, validatePresetShape } from './schema.js';

const fixed=n=>({mode:"fixed",value:n}),auto=()=>({mode:"auto"});
const flow=(padding=20,gap=12)=>({type:"flow",direction:"vertical",padding,gap});
const placement=(type,slot,size={x:{mode:"fit"},y:{mode:"fit"}})=>({drawOrder:0,size,byLayout:{[type]:slot}});
const text=(id,markdown,size)=>({id,kind:"content",type:"text",common:{},placement:placement("flow",{},size),properties:{},data:{markdown}});
const root=(id,layout,extent,children=[])=>makeContainer({id,placement:null,layout,extent,appearance:{background:"#ffffff"},children});
function builtins(){
  const panels={hierarchy:true,properties:true,tools:true};
  const standard={
    view:"scroll",mode:"composition",panels,
    defaults:{container:{layout:flow(12,8),extent:{x:fixed(240),y:fixed(160)},appearance:{background:"#ffffff",border:"1px solid #cccccc"}},content:{}},
    templates:{document:root("standard-root",flow(),{x:fixed(800),y:auto()}),page:null}
  };
  const note=copyJson(standard);
  note.mode="content";note.defaults.content.text={properties:{fontSize:16},size:{x:{mode:"fill"},y:{mode:"fit"}}};
  note.templates.document=root("note-root",flow(32,16),{x:fixed(680),y:auto()},[text("note-text","# Untitled note\n\nStart writing.",{x:{mode:"fill"},y:{mode:"fit"}})]);
  const board=copyJson(standard);board.view="canvas";
  board.templates.document=root("board-root",{type:"freeform",padding:16},{x:{mode:"unbounded"},y:{mode:"unbounded"}});
  const notebook=copyJson(standard);notebook.view="paged";notebook.mode="content";
  const page=root("page-template",{type:"grid",columns:1,rows:1,padding:24,gap:0},{x:fixed(600),y:fixed(800)},[
    {id:"page-text",kind:"content",type:"text",common:{},placement:placement("grid",{column:1,row:1,columnSpan:1,rowSpan:1},{x:{mode:"fill"},y:{mode:"fill"}}),properties:{},data:{markdown:"## New page\n\nStart writing."}}
  ]);
  notebook.templates.page=page;
  const first=copyJson(page);first.placement=placement("flow",{});
  notebook.templates.document=root("notebook-root",flow(16,20),{x:{mode:"available"},y:auto()},[first]);
  return [
    {id:"standard",name:"Standard",config:standard},
    {id:"note",name:"Text note",config:note},
    {id:"board",name:"Freeform board",config:board},
    {id:"notebook",name:"Paged notebook",config:notebook}
  ].map(snapshot);
}
function standardPreset(){return copyJson(builtins()[0].config);}
function normalizePreset(preset){return completePreset(preset,standardPreset());}
function templateFromBlock(block){invariant(block.kind==="container","template","select a container");const copy=copyJson(block);copy.placement=null;return copy;}
function templateResources(config,registry){
  const ids=new Set();
  for(const root of [config.templates?.document,config.templates?.page]){
    if(!root)continue;
    walk(root,b=>{if(b.kind==="content"){
      const m=registry.require("content",b.type);
      for(const id of moduleReferences(m,b).resources)ids.add(id);
    }});
  }
  return ids;
}
function instantiateTemplate(template,registry,{idFactory=freshId,used=new Set()}={}){
  invariant(template?.kind==="container","template","missing container template");
  const clone=copyJson(template),map=new Map(),original=new Set();
  walk(clone,b=>{invariant(!original.has(b.id),"template","duplicate template ID");original.add(b.id);used.add(b.id);});
  walk(clone,b=>map.set(b.id,uniqueId(idFactory,used)));
  walk(clone,b=>{
    const old=b.id;b.id=map.get(old);
    if(b.kind!=="content")return;
    const m=registry.require("content",b.type),refs=moduleReferences(m,b);
    if(refs.blocks.length){
      invariant(refs.blocks.every(id=>map.has(id)),"template","external block reference");
      invariant(m.remapReferences,"template","module cannot remap references");
      const result=m.remapReferences({data:b.data,properties:b.properties},id=>map.get(id)||id);
      b.data=copyJson(result.data);b.properties=copyJson(result.properties);
      const after=moduleReferences(m,b);
      invariant(JSON.stringify([...after.blocks].sort())===JSON.stringify(refs.blocks.map(id=>map.get(id)).sort()),"template","incorrect remapped references");
      invariant(JSON.stringify([...after.resources].sort())===JSON.stringify([...refs.resources].sort()),"template","resource references changed");
    }
  });
  return clone;
}
function resourceContext(engine,config,registry){
  const store=new ResourceStore(),metadata={};
  for(const id of templateResources(config,registry)){
    invariant(engine,"preset","template requires document resources");
    const info=engine.resourceInfo(id);
    store.put(engine.readResource(id),info.mime,{id});
    metadata[id]=copyJson(engine.document.resources[id]);
  }
  return {store,metadata};
}
function validateConfiguration(config,registry,engine=null){
  validatePresetShape(config,registry);
  const p=normalizePreset(config);
  // Validate against metadata and the existing immutable resource service without copying bytes.
  const metadata={};
  for(const id of templateResources(p,registry)){
    invariant(engine,"preset","template requires document resources");
    engine.resourceInfo(id);metadata[id]=copyJson(engine.document.resources[id]);
  }
  const store={info:id=>engine?.resourceInfo(id)};
  const probe=makeDocument({id:"preset-check",root:makeContainer({id:"probe-root"}),preset:p,resources:metadata});
  validateDocument(probe,registry,store);
  return p;
}
function newFromPreset(config,registry,{sourceEngine=null,idFactory=freshId,title="Untitled"}={}){
  const p=validateConfiguration(config,registry,sourceEngine);
  const {store,metadata}=resourceContext(sourceEngine,p,registry);
  const template=p.templates.document||standardPreset().templates.document;
  const used=new Set(sourceEngine?indexBlocks(sourceEngine.document).keys():[]);
  if(sourceEngine)used.add(sourceEngine.document.id);
  const id=uniqueId(idFactory,used);
  const root=instantiateTemplate(template,registry,{idFactory,used});
  const document=makeDocument({id,title,root,preset:p,resources:metadata});
  validateDocument(document,registry,store);
  return {document,resources:store};
}
function addPage(tx,config,registry,placementOptions,{idFactory=freshId}={}){
  const template=config.templates?.page;
  invariant(template,"page","active preset has no page template");
  const root=tx.draft.root;
  const used=new Set(indexBlocks(tx.draft).keys());
  const page=instantiateTemplate(template,registry,{idFactory,used});
  page.placement=copyJson(placementOptions.placement);
  page.placement.size={x:{mode:"fixed",value:page.extent.x.value},y:{mode:"fixed",value:page.extent.y.value}};
  return tx.add(root.id,page);
}
function creationOptions(base,config,type){
  const out=copyJson(base),defaults=config.defaults||{};
  if(type==="container"){
    Object.assign(out,copyJson(defaults.container||{}));
  }else{
    const d=defaults.content?.[type];
    if(d){
      if(d.common)out.common=copyJson(d.common);
      if(d.properties)out.properties=copyJson(d.properties);
      if(d.size)out.placement.size=copyJson(d.size);
    }
  }
  return out;
}

export { builtins, standardPreset, normalizePreset, templateFromBlock, templateResources, instantiateTemplate, validateConfiguration, newFromPreset, addPage, creationOptions };

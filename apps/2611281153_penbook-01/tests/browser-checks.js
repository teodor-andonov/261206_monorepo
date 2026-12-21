import { Renderer, Navigator, createRegistry, Engine, makeDocument, makeContainer, convertLayout, importImage } from '../src/index.js';
import { note, board, sheet, pages } from './fixtures/spatial.js';

function check(ok,msg){if(!ok)throw Error(msg);}
const near=(a,b,n=2)=>Math.abs(a-b)<=n;
function harness(doc,fixture){
  const viewport=doc.createElement("div"),stage=doc.createElement("div");
  Object.assign(viewport.style,{position:"fixed",left:"-10000px",top:"0",width:"800px",height:"600px"});
  viewport.append(stage);doc.body.append(viewport);
  const r=new Renderer({...fixture,host:stage,rootSize:{x:true,y:true}});
  r.render();const nav=new Navigator({...fixture,renderer:r,viewport,stage});
  return {r,nav,viewport,stage,...fixture,close(){nav.dispose();r.dispose();fixture.engine.dispose();viewport.remove();}};
}
async function runBrowserChecks(doc){
  const results=[];
  async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:e.message});}}
  const withFixture=(fixture,fn)=>async()=>{const h=harness(doc,fixture());try{await fn(h);}finally{h.close();}};
  await test("semantic Markdown, image sharing, static SVG and keyed updates",withFixture(note,async h=>{
    const heading=h.r.node("heading"),img=h.r.node("image").querySelector("img"),svg=h.r.node("figure").querySelector("svg");
    check(heading.querySelector("h1")&&heading.querySelector("strong")&&heading.querySelector("ul"),"semantic elements missing");
    check(img.src===h.r.node("image-two").querySelector("img").src,"resource not shared");
    await img.decode();check(img.naturalWidth===1,"PNG not decoded");
    check(svg&&svg.querySelector("path"),"SVG missing");
    h.engine.context("heading").commit("edit",p=>{p.data.markdown="# Changed";});h.r.render();
    check(h.r.node("heading")===heading&&h.r.node("image").querySelector("img")===img&&h.r.node("figure").querySelector("svg")===svg,"unaffected DOM remounted");
    check(heading.querySelector("h1").textContent==="Changed","text update failed");
  }));
  await test("grid full-page overlap, explicit draw order, fixed dimensions",withFixture(sheet,h=>{
    const root=h.r.contentNode("root"),overlay=h.r.node("annotation"),base=h.r.node("sheet-figure");
    check(root.offsetWidth===600&&root.offsetHeight===360,"fixed extent incorrect");
    check(near(overlay.offsetWidth,600)&&near(overlay.offsetHeight,360),"overlay does not span grid");
    check(Number(doc.defaultView.getComputedStyle(overlay).zIndex)>Number(doc.defaultView.getComputedStyle(base).zIndex),"draw order not above");
    check(root.children[0].dataset.blockId==="sheet-title","structural order altered");
    h.engine.transact("stack",tx=>{tx.block("annotation").placement.drawOrder=-1;});h.r.render();
    check(root.children[0].dataset.blockId==="sheet-title"&&Number(doc.defaultView.getComputedStyle(overlay).zIndex)===-1,"stack change incorrect");
  }));
  await test("negative freeform bounds, camera inverse, conversion and undo",withFixture(board,h=>{
    const bounds=h.r.bounds("root"),root=h.r.contentNode("root");
    check(bounds.x===-160&&bounds.y===-60,"negative origin missing");
    check(root.offsetWidth>=592&&root.offsetHeight>=352,"finite bounds incomplete");
    h.nav.setView("canvas");h.nav.fit();const source=h.engine.document;
    const rect=root.getBoundingClientRect(),c=h.nav.camera;
    const local=h.nav.toDocument(rect.left+c.scale*16,rect.top+c.scale*16);
    check(near(local.x,-160)&&near(local.y,-60),"camera inverse wrong");
    h.nav.zoom(1.5);check(h.engine.document===source,"navigation changed source");
    for(const type of ["grid","flow","freeform"]){h.engine.transact(type,tx=>convertLayout(tx,"root",{type}));h.r.render();}
    check(h.engine.block("negative").placement.byLayout.freeform.x===-160,"free placement lost");
    h.engine.undo();h.engine.undo();h.engine.undo();h.r.render();check(h.engine.document===source,"undo failed");
  }));
  await test("nested available root, nested freeform and paged view without source edits",withFixture(pages,h=>{
    const source=h.engine.document,first=h.r.node("page-1"),second=h.r.node("page-2");
    check(first.offsetWidth===520&&second.offsetWidth===520,"nested fixed extent");
    check(h.r.bounds("nested-board").x===-45,"nested board bounds");
    h.nav.setView("paged");h.nav.goTo(1);
    check(first.hidden&&!second.hidden&&h.r.node("nested-board").hidden,"paged visibility");
    h.nav.setView("scroll");check(!first.hidden&&!second.hidden&&h.engine.document===source,"view changed source or failed restoration");
  }));
  await test("unsafe Markdown and SVG are inert; remote attributes stripped",withFixture(sheet,h=>{
    h.engine.context("sheet-title").commit("unsafe text",p=>{p.data.markdown="<img src=x onerror=alert(1)> [bad](javascript:alert(1))";});
    h.engine.context("annotation").commit("unsafe SVG",p=>{p.data.svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" onload="alert(1)"><script>alert(1)</script><foreignObject><div>bad</div></foreignObject><image href="https://example.com/x"/><rect width="20" height="20" fill="url(https://example.com/y)"/></svg>';});
    h.r.render();const t=h.r.node("sheet-title"),s=h.r.node("annotation");
    check(!t.querySelector("img")&&!t.querySelector("a"),"unsafe Markdown executed");
    check(!s.querySelector("script,foreignObject,image")&&!s.querySelector("svg").hasAttribute("onload"),"unsafe SVG nodes");
    check(!s.querySelector("rect").hasAttribute("fill"),"remote paint retained");
    check(s.querySelector("[data-sanitized]"),"no sanitization diagnostic");
  }));
  await test("presentation reuses content/layout renderer and does not mutate source",withFixture(sheet,h=>{
    const host=doc.createElement("div");doc.body.append(host);
    const p=new Renderer({engine:h.engine,registry:h.registry,host,mode:"presentation"});
    try{
      const before=h.engine.document;p.render();
      check(p.node("annotation").querySelector("svg").outerHTML===h.r.node("annotation").querySelector("svg").outerHTML,"presentation SVG diverged");
      check(p.node("sheet-title").querySelector("h1").outerHTML===h.r.node("sheet-title").querySelector("h1").outerHTML,"presentation text diverged");
      check(h.engine.document===before,"presentation changed source");
    }finally{p.dispose();host.remove();}
  }));
  await test("horizontal and vertical flow fixed-fit-fill use native layout",()=>{
    const registry=createRegistry();
    const engine=new Engine({registry,document:makeDocument({id:"sizing",root:makeContainer({
      id:"root",layout:{type:"flow",direction:"horizontal",gap:10,padding:10},
      extent:{x:{mode:"fixed",value:600},y:{mode:"fixed",value:180}}
    })})});
    engine.transact("sizes",tx=>{
      const size=(x,y)=>({drawOrder:0,byLayout:{flow:{}},size:{x,y}});
      tx.addContent("root","text",{id:"fixed",placement:size({mode:"fixed",value:100},{mode:"fill"}),data:{markdown:"Fixed"}});
      tx.addContent("root","text",{id:"fit",placement:size({mode:"fit"},{mode:"fit"}),data:{markdown:"Fit"}});
      tx.addContent("root","text",{id:"fill",placement:size({mode:"fill"},{mode:"fill"}),data:{markdown:"Fill"}});
    });
    const h=harness(doc,{engine,registry});
    try {
      const fixed=h.r.node("fixed"),fit=h.r.node("fit"),fill=h.r.node("fill");
      check(fixed.offsetWidth===100&&fixed.offsetHeight===160,"fixed or cross-axis fill incorrect");
      check(fit.offsetWidth>0&&fit.offsetWidth<100,"fit width not intrinsic");
      check(near(fixed.offsetWidth+fit.offsetWidth+fill.offsetWidth,560),"remaining horizontal width not filled");
      engine.transact("vertical",tx=>{tx.block("root").layout.direction="vertical";tx.block("fixed").placement.size.y={mode:"fixed",value:40};});
      h.r.render();
      check(fixed.offsetHeight===40&&fill.offsetWidth===580,"vertical size incorrect");
      check(near(fixed.offsetHeight+fit.offsetHeight+fill.offsetHeight,140),"remaining vertical height not filled");
    }finally{h.close();}
  });
  await test("reparent keeps mounted content; unknown payload has safe placeholder",withFixture(pages,h=>{
    const node=h.r.node("page-1-title"),content=h.r.node("page-1-title").querySelector("h1");
    h.engine.transact("move",tx=>tx.move("page-1-title","page-2",0));h.r.render();
    check(h.r.node("page-1-title")===node&&node.querySelector("h1")===content,"reparent remounted content");
    check(node.parentElement===h.r.contentNode("page-2"),"wrong parent");
    h.engine.transact("unknown",tx=>{const b=tx.block("page-1-title");b.type="future-type";b.data={opaque:"<script>bad</script>"};});
    h.r.render();
    check(h.r.node("page-1-title").querySelector(".pb-placeholder")&&!h.r.node("page-1-title").querySelector("script"),"unsafe or missing unknown placeholder");
    check(h.engine.block("page-1-title").data.opaque==="<script>bad</script>","unknown data lost");
  }));
  await test("file-byte image replacement uses one transaction and preserves original bytes",withFixture(note,async h=>{
    const original=h.engine.block("image").data.resourceId,bytes=h.engine.readResource(original);
    const file=new File([bytes],"duplicate.png",{type:"image/png"});
    await importImage(h.engine,"image",file);
    check(h.engine.block("image").data.resourceId===original&&h.engine.resourceCount===1,"identical image not deduplicated");
    await importImage(h.engine,"image",new File([new Uint8Array([1,2,3])],"bytes.png",{type:"image/png"}));
    const replacement=h.engine.block("image").data.resourceId;
    check(replacement!==original&&h.engine.readResource(replacement).join(",")==="1,2,3","original file bytes not preserved");
    h.engine.undo();h.r.render();
    check(h.engine.block("image").data.resourceId===original,"image undo failed");
    await h.r.node("image").querySelector("img").decode();
  }));
  await test("registration-only content renders and updates without core changes",()=>{
    const registry=createRegistry();
    registry.register("content",{id:"smoke",defaultData:{text:"Test"},defaultProperties:{tone:"plain"},properties:{tone:{type:"enum",options:["plain","accent"]}},validate(){},
      mount(host,ctx){const n=doc.createElement("p");host.append(n);this.update(n,ctx);return n;},
      update(n,ctx){n.textContent=ctx.data.text+" "+ctx.properties.tone;},unmount(){},renderPresentation(host,ctx){check(!("commit" in ctx),"presentation context exposes commit");return this.mount(host,ctx);}
    });
    const engine=new Engine({document:makeDocument({id:"test",root:makeContainer({id:"root"})}),registry,idFactory:()=>"smoke-id"});
    engine.transact("add",tx=>tx.addContent("root","smoke"));
    const h=harness(doc,{engine,registry});
    try{
      const p=h.r.node("smoke-id").querySelector("p");
      engine.context("smoke-id").commit("update",v=>{v.properties.tone="accent";});h.r.render();
      check(h.r.node("smoke-id").querySelector("p")===p&&p.textContent==="Test accent","registered renderer not updated");
      const host=doc.createElement("div"),present=new Renderer({engine,registry,host,mode:"presentation",observe:false});
      try{present.render();check(present.node("smoke-id").querySelector("p").textContent==="Test accent","registered presentation failed");}
      finally{present.dispose();}
    }
    finally{h.close();}
  });
  return results;
}

export { runBrowserChecks };

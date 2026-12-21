import { copyJson, identifier } from '../src/core/json.js';
import { makeRegistry } from '../src/layouts/model.js';
import { ResourceStore } from '../src/resources/store.js';
import { makeDocument, makeContainer, makeContent, indexBlocks } from '../src/core/model.js';
import { insertBlock } from '../src/core/operations.js';
import { Engine } from '../src/core/engine.js';
import { registerSmoke, sequentialIds, sourceFixture } from './smoke-module.js';

function check(ok,message="assertion failed"){if(!ok)throw new Error(message)}

function equal(a,b){check(JSON.stringify(a)===JSON.stringify(b),`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`)}

function throws(fn,pattern){let error;try{fn()}catch(e){error=e}check(error&&(!pattern||pattern.test(String(error.message))),`expected exception ${pattern}, got ${error?.message}`)}

function setup({doc=sourceFixture(),resources=new ResourceStore({idFactory:sequentialIds("asset")}),historyLimit=100,urlPlatform}={}){const registry=registerSmoke(makeRegistry());const engine=new Engine({document:doc,registry,resources,idFactory:sequentialIds("block"),historyLimit,urlPlatform});return {engine,registry,resources}}

function baseCases(){
 return [
 ["valid source-only tree and effective properties",()=>{const {engine}=setup();equal(engine.diagnostics,[]);equal(engine.properties("note"),{tone:"plain"});equal(engine.block("note").properties,{});check(Object.isFrozen(engine.block("note").data));equal(indexBlocks(engine.document).size,4)}],
 ["registry categories, duplicate registration and sealing",()=>{const registry=registerSmoke(makeRegistry());equal(registry.list("layout").map(x=>x.id),["freeform","flow","grid"]);equal(registry.list("view").length,3);throws(()=>registerSmoke(registry),/duplicate/);throws(()=>registry.register("format",{id:"bad"}),/callback/);registry.register("format",{id:"test",encode:v=>v,decode:v=>v});const {engine}=setup();check(engine.document);registry.seal();throws(()=>registry.register("view",{id:"other"}),/closed/)}],
 ["unknown payload remains intact with diagnostic",()=>{const doc=sourceFixture();doc.root.children[0].type="unimplemented";doc.root.children[0].data={opaque:[1,"</script>",{a:true}]};const {engine}=setup({doc});equal(engine.diagnostics[0].code,"unsupported-content");engine.transact("rename",tx=>{tx.draft.title="Changed"});equal(engine.block("note").data,doc.root.children[0].data);engine.undo();equal(engine.document,doc)}],
 ["schema, root and atomic boundaries",()=>{for(const [edit,pattern] of [[d=>d.schemaVersion=99,/schemaVersion/],[d=>d.root.kind="content",/root/],[d=>d.root.children[0].children=[],/atomic/],[d=>d.root.children[1].data={},/container/],[d=>d.root.children[1].id="note",/duplicate ID/],[d=>d.preset.view="bogus",/unsupported/]]){const doc=sourceFixture();edit(doc);throws(()=>setup({doc}),pattern)}}],
 ["reject non-JSON, cycles, sparse arrays, and hostile keys",()=>{const doc=sourceFixture();doc.metadata.bad=Infinity;throws(()=>setup({doc}),/numeric/);const d=sourceFixture();d.metadata.cycle=d;throws(()=>setup({doc:d}),/cyclic/);throws(()=>copyJson([,1]),/sparse/);throws(()=>copyJson(JSON.parse('{"__proto__":{}}')),/unsafe/);throws(()=>copyJson({a:undefined}),/not JSON/);throws(()=>copyJson({get a(){return 1}}),/data property/)}],
 ["validate spatial extent, grid span, inactive placement and sizing",()=>{const {engine}=setup();for(const [edit,pattern] of [[tx=>{tx.block("nested").children[0].placement.byLayout.grid.columnSpan=3},/grid span/],[tx=>{tx.block("nested").extent.x={mode:"unbounded"}},/unbounded/],[tx=>{tx.block("nested").extent.x={mode:"fixed",value:0}},/numeric/],[tx=>{tx.block("note").placement.byLayout.freeform={x:2,y:"bad"}},/numeric/],[tx=>{tx.block("note").placement.size.x={mode:"fill",value:5}},/only fixed/]])throws(()=>engine.transact("bad",edit),pattern);check(!engine.dirty&&!engine.canUndo)}],
 ["generic insert with module defaults and property declarations",()=>{const {engine,registry}=setup();const id=engine.transact("insert",tx=>tx.addContent("nested","test-note")).value;equal(engine.block(id).data,{text:"",asset:null,target:null});equal(engine.block(id).placement.byLayout.grid,{column:1,row:1,columnSpan:1,rowSpan:1});equal(registry.require("content","test-note").properties.tone.type,"enum");engine.undo();throws(()=>engine.block(id),/not found/)}],
 ["reparent and reorder keep identity; draw order is independent",()=>{const {engine}=setup();engine.transact("move",tx=>{tx.move("note","nested",0);tx.block("note").placement.drawOrder=20});equal(engine.block("nested").children.map(b=>b.id),["note","second"]);equal(engine.block("note").data.text,"# Foundation");engine.transact("reorder",tx=>tx.move("second","nested",0));equal(engine.block("nested").children.map(b=>b.id),["second","note"]);equal(engine.block("note").placement.drawOrder,20);engine.undo();engine.undo();equal(engine.document,sourceFixture())}],
 ["invalid destination, root operation, cycle and index roll back",()=>{const {engine}=setup();for(const [fn,p] of [[tx=>tx.move("nested","nested"),/subtree/],[tx=>tx.move("root","nested"),/root/],[tx=>tx.remove("root"),/root/],[tx=>tx.move("second","note"),/not a container/],[tx=>tx.move("second","root",99),/numeric/]])throws(()=>engine.transact("bad",fn),p);equal(engine.document,sourceFixture());check(!engine.canUndo)}],
 ["duplicate subtree remaps internal block references, preserves external ones",()=>{const {engine}=setup();engine.transact("add peer",tx=>tx.addContent("nested","test-note",{id:"peer",data:{text:"peer",asset:null,target:"second"}}));const id=engine.transact("duplicate",tx=>tx.duplicate("nested")).value;const clone=engine.block(id);check(clone.id!=="nested");check(clone.children[0].id!=="second");equal(clone.children[0].data.target,"note");equal(clone.children[1].data.target,clone.children[0].id);equal(indexBlocks(engine.document).size,8);engine.undo();equal(indexBlocks(engine.document).size,5)}],
 ["reject dangling block references, delete and undo atomically",()=>{const {engine}=setup();throws(()=>engine.transact("delete referenced",tx=>tx.remove("note")),/missing block reference/);engine.transact("delete both",tx=>{tx.remove("second");tx.remove("note")});equal(indexBlocks(engine.document).size,2);engine.undo();equal(engine.document,sourceFixture())}],
 ["scoped module context, command and native presentation hook",()=>{const {engine,registry}=setup();const ctx=engine.context("note");const module=registry.require("content",ctx.type);check(!("draft" in ctx));module.commands(ctx)[0].run();equal(ctx.data.text,"# Foundation!");equal(module.renderPresentation({data:ctx.data}),{tag:"p",text:"# Foundation!"});ctx.commit("tone",p=>{p.properties.tone="accent"});equal(ctx.properties,{tone:"accent"});throws(()=>ctx.commit("invalid",p=>p.properties.tone="other"),/invalid tone/);engine.undo();equal(ctx.properties,{tone:"plain"});engine.undo();equal(ctx.data.text,"# Foundation")}],
 ["history chronological across structural, content and source edits",()=>{const {engine}=setup();const start=engine.document;engine.context("note").commit("write",p=>p.data.text="Edited");engine.transact("move",tx=>tx.move("note","nested",0));engine.context("second").commit("second edit",p=>p.data.text="Other");equal(engine.undoLabel,"second edit");engine.undo();equal(engine.block("second").data.text,"Nested block");engine.undo();equal(engine.document.root.children[0].id,"note");engine.undo();check(engine.document===start&&!engine.dirty);engine.redo();equal(engine.block("note").data.text,"Edited");engine.redo();engine.redo();equal(engine.block("second").data.text,"Other");engine.undo();engine.transact("new edit",tx=>tx.draft.title="branch");check(!engine.canRedo)}],
 ["invalid source, nested transaction and escaped drafts do not mutate state",()=>{const {engine}=setup();let leaked,leakedTx;engine.transact("edit",tx=>{leaked=tx.draft;leakedTx=tx;tx.draft.title="Committed"});leaked.title="Uncommitted";equal(engine.document.title,"Committed");throws(()=>leakedTx.remove("note"),/ended/);throws(()=>engine.transact("bad",tx=>{tx.draft.title="bad";engine.undo()}),/nested/);throws(()=>engine.transact("bad id",tx=>tx.draft.id="other"),/identity/);throws(()=>engine.transact("source",tx=>tx.replaceSource({})),/format/);equal(engine.document.title,"Committed");check(!engine.transact("no-op",()=>{}).changed)}],
 ["saved snapshot and bounded history",()=>{const {engine}=setup({historyLimit:2});engine.transact("one",tx=>tx.draft.title="1");const one=engine.document;engine.transact("two",tx=>tx.draft.title="2");engine.markSaved(one);check(engine.dirty);engine.undo();check(!engine.dirty);engine.redo();engine.transact("three",tx=>tx.draft.title="3");engine.undo();engine.undo();check(!engine.canUndo&&!engine.dirty);throws(()=>engine.markSaved(copyJson(engine.document)),/snapshot/)}],
 ["resource immutable bytes, MIME and bytewise deduplication",()=>{const store=new ResourceStore({idFactory:sequentialIds("asset")});const input=new Uint8Array([1,2,3]);const a=store.put(input,"image/png");input[0]=9;equal([...store.read(a.id)],[1,2,3]);const copy=store.read(a.id);copy[0]=8;equal([...store.read(a.id)],[1,2,3]);equal(store.put(new Uint8Array([1,2,3]),"image/png"),a);check(store.put(new Uint8Array([1,2,3]),"image/webp").id!==a.id);throws(()=>store.put(input,"image/png",{id:a.id}),/immutable/);throws(()=>store.put(input,"bad"),/MIME/);const fork=store.fork();fork.put(new Uint8Array([4]),"image/png");equal(store.count,2);equal(fork.count,3)}],
 ["asset imports are atomic, shared and survive undo without byte duplication",()=>{const {engine}=setup();const id=engine.context("note").commit("asset",(p,services)=>{p.data.asset=services.importResource(new Uint8Array([7,9]),"image/png");return p.data.asset}).value;engine.context("second").commit("share",(p,s)=>{p.data.asset=s.importResource(new Uint8Array([7,9]),"image/png")});equal(engine.block("second").data.asset,id);equal(engine.resourceCount,1);const dup=engine.transact("copy",tx=>tx.duplicate("second")).value;equal(engine.block(dup).data.asset,id);throws(()=>engine.transact("invalid asset",tx=>{tx.importResource(new Uint8Array([99]),"image/png");tx.block("note").data.asset="missing"}),/missing resource/);equal(engine.resourceCount,1);throws(()=>engine.transact("remove in use",tx=>tx.removeResource(id)),/missing resource/);engine.undo();engine.undo();engine.undo();throws(()=>engine.readResource(id),/not in current/);equal(engine.resourceCount,1);engine.redo();equal([...engine.readResource(id)],[7,9])}],
 ["missing payload and metadata mismatch explicitly diagnosed",()=>{const doc=sourceFixture();doc.resources.asset={mime:"image/png",byteLength:3};doc.root.children[0].data.asset="asset";throws(()=>setup({doc}),/missing binary/);const resources=new ResourceStore();resources.put(new Uint8Array([1]),"image/png",{id:"asset"});throws(()=>setup({doc,resources}),/metadata mismatch/);doc.resources.asset.byteLength=1;const {engine}=setup({doc,resources});equal([...engine.readResource("asset")],[1])}],
 ["reference-counted object URLs, idempotent release and disposal",()=>{let serial=0;const revoked=[];const platform={create:(bytes,mime)=>{equal([...bytes],[42]);equal(mime,"image/png");return `blob:test-${++serial}`},revoke:url=>revoked.push(url)};const {engine}=setup({urlPlatform:platform});const id=engine.transact("import",tx=>tx.importResource(new Uint8Array([42]),"image/png")).value;const a=engine.acquireResourceUrl(id),b=engine.acquireResourceUrl(id);equal(a.url,b.url);a.release();a.release();equal(revoked,[]);b.release();equal(revoked,["blob:test-1"]);const c=engine.acquireResourceUrl(id);engine.dispose();equal(revoked,["blob:test-1","blob:test-2"]);c.release();equal(revoked.length,2);throws(()=>engine.transact("disposed",()=>{}),/disposed/)}],
 ["identity collision retries and resource-free history",()=>{const ids=["note","root","fresh"];const registry=registerSmoke(makeRegistry());const engine=new Engine({document:sourceFixture(),registry,idFactory:()=>ids.shift()});const id=engine.transact("add",tx=>tx.addContent("root","test-note")).value;equal(id,"fresh");equal(engine.resourceCount,0)}],
 ["source-only JSON round trip preserves native strings and unknown properties",()=>{const {engine}=setup();engine.transact("source",tx=>{const parsed=JSON.parse(JSON.stringify(tx.draft));parsed.root.children[0].data.text="</script> & <svg>";parsed.root.children[0].properties.extra={a:1};tx.replaceSource(parsed)});const doc=JSON.parse(JSON.stringify(engine.document));equal(setup({doc}).engine.document,doc);equal(doc.root.children[0].data.text,"</script> & <svg>")}],
 ["module-owned internal reference remapping required",()=>{const registry=makeRegistry();registry.register("content",{id:"ref",defaultData:{target:""},validate({data}){identifier(data.target,"target")},references({data}){return {blocks:[data.target]}}});const doc=makeDocument({id:"d",root:makeContainer({id:"r"})});insertBlock(doc,registry,"r",makeContainer({id:"c"}));insertBlock(doc,registry,"c",makeContent(registry,"ref",{id:"child",data:{target:"c"}}));const engine=new Engine({document:doc,registry,idFactory:sequentialIds()});throws(()=>engine.transact("copy",tx=>tx.duplicate("c")),/must remap/);equal(engine.document,doc)}]
 ]
}

function additionalCases() {
  return [
    ["registry seals with the engine and new layout declares unbounded support", () => {
      const registry = registerSmoke(makeRegistry());
      registry.register("layout", {
        id: "test-open", supportsUnbounded: true,
        validate() {}, validatePlacement() {}, validateChild() {}, defaultPlacement() { return {}; }
      });
      const doc = makeDocument({
        id: "open-doc",
        root: makeContainer({
          id: "open-root",
          layout: { type: "test-open" },
          extent: { x: { mode: "unbounded" }, y: { mode: "unbounded" } }
        })
      });
      const engine = new Engine({ document: doc, registry, idFactory: sequentialIds() });
      engine.transact("generic add", tx => tx.addContent("open-root", "test-note"));
      equal(engine.document.root.children.length, 1);
      throws(() => registry.register("view", { id: "too-late" }), /closed/);
    }],
    ["asynchronous callbacks, thrown errors and failed asset imports are atomic", () => {
      const { engine } = setup();
      const before = engine.document;
      throws(() => engine.transact("async", tx => {
        tx.draft.title = "must not commit";
        return Promise.resolve();
      }), /asynchronous/);
      throws(() => engine.transact("throw", tx => {
        tx.importResource(new Uint8Array([12]), "image/png");
        throw new Error("explicit failure");
      }), /explicit failure/);
      check(engine.document === before);
      check(!engine.dirty && !engine.canUndo);
      equal(engine.resourceCount, 0);
      throws(() => engine.context("note").commit("async module", p => {
        p.data.text = "must not commit";
        return Promise.resolve();
      }), /asynchronous/);
      check(engine.document === before);
    }],
    ["explicit resource removal and undo; repeated imports preserve metadata", () => {
      const { engine } = setup();
      const bytes = new Uint8Array([5, 6]);
      const id = engine.transact("import", tx => {
        const rid = tx.importResource(bytes, "image/png");
        tx.draft.resources[rid].label = "original";
        return rid;
      }).value;
      check(!engine.transact("dedup", tx => tx.importResource(bytes, "image/png")).changed);
      equal(engine.document.resources[id].label, "original");
      engine.transact("remove unreferenced", tx => tx.removeResource(id));
      throws(() => engine.readResource(id), /not in current/);
      engine.undo();
      equal([...engine.readResource(id)], [5, 6]);
      engine.redo();
      equal(engine.resourceCount, 1);
      engine.dispose();
      equal(engine.resourceCount, 0);
      throws(() => engine.resourceInfo(id), /disposed/);
    }],
    ["incorrect remapping is rejected instead of silently referencing original siblings", () => {
      const registry = makeRegistry();
      registry.register("content", {
        id: "bad-ref",
        defaultData: { target: "unused" },
        validate({ data }) { identifier(data.target, "target"); },
        references({ data }) { return { blocks: [data.target] }; },
        remapReferences(payload) { return payload; }
      });
      const doc = makeDocument({ id: "doc", root: makeContainer({ id: "root" }) });
      insertBlock(doc, registry, "root", makeContainer({ id: "group" }));
      insertBlock(doc, registry, "group",
        makeContent(registry, "bad-ref", { id: "inside", data: { target: "group" } }));
      const engine = new Engine({ document: doc, registry, idFactory: sequentialIds() });
      throws(() => engine.transact("bad copy", tx => tx.duplicate("group")), /incorrect duplicate references/);
      equal(engine.document, doc);
    }],
    ["freeform negative positions, available extents and explicit placement validation", () => {
      const { engine } = setup();
      const board = engine.transact("board", tx => tx.addContainer("root", {
        layout: { type: "freeform" },
        extent: { x: { mode: "unbounded" }, y: { mode: "unbounded" } }
      })).value;
      engine.transact("position", tx => {
        tx.move("note", board, 0, {
          placement: {
            drawOrder: 2,
            size: { x: { mode: "fixed", value: 120 }, y: { mode: "fit" } },
            byLayout: { freeform: { x: -50, y: 200 } }
          }
        });
        tx.block("nested").extent.x = { mode: "available" };
      });
      equal(engine.block("note").placement.byLayout.freeform, { x: -50, y: 200 });
      equal(engine.block("nested").extent.x.mode, "available");
      const before = engine.document;
      throws(() => engine.transact("invalid placement", tx =>
        tx.move("note", "root", 0, { placement: null })), /plain object/);
      check(engine.document === before);
    }],
    ["invalid subtree insertion does not mutate transaction draft even if error is caught", () => {
      const { engine } = setup();
      engine.transact("recover inside callback", tx => {
        const container = makeContainer({ id: "new-group", children: [
          makeContainer({ id: "duplicated" }), makeContainer({ id: "duplicated" })
        ] });
        throws(() => tx.add("root", container), /ID already exists/);
        tx.draft.title = "Valid edit";
      });
      equal(engine.document.root.children.map(b => b.id), ["note", "nested"]);
      equal(engine.document.title, "Valid edit");
    }],
    ["supplied resource store is isolated and disposed module context is stale", () => {
      const { engine, resources } = setup();
      const info = resources.put(new Uint8Array([3]), "image/png");
      equal(resources.count, 1);
      equal(engine.resourceCount, 0);
      throws(() => engine.readResource(info.id), /not in current/);
      const ctx = engine.context("note");
      engine.dispose();
      throws(() => ctx.data, /disposed/);
    }]
  ];
}

function cases() {
  return [...baseCases(), ...additionalCases()];
}

export { check, equal, throws, setup, cases };

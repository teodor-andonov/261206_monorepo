import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import "../src/setup.js";
import { contentBlocks, DocumentHistory, validateDocument } from "../src/document.js";
import { cloneBlock, transferBlocks } from "../src/blocks.js";
import { convertLayout } from "../src/spatial.js";
import { parseMarkdown, serializeMarkdown } from "../src/markdown.js";

const note = () => JSON.parse(readFileSync(new URL("../public/demos/workshop-follow-up.json", import.meta.url), "utf8"));

test("containers hold ordered blocks and unknown content data survives validation", () => {
  const data = note();
  const [first, second] = data.root.children;
  second.type = "future-module";
  second.data = { custom: ["keep this", { value: 3 }] };
  data.root.children = [first, {
    id: "nested", kind: "container", layout: "vertical-flow", children: [second],
  }];
  assert.equal(validateDocument(data), data);
  assert.deepEqual(contentBlocks(data.root), [first, second]);
  assert.deepEqual(second.data, { custom: ["keep this", { value: 3 }] });
});

test("critical structure and known payloads are validated", () => {
  const invalidCases = [
    [data => { data.version = 2; }, /version 1/],
    [data => { data.root.layout = "unsupported"; }, /Unsupported layout/],
    [data => { data.root.width = -1; }, /Invalid width/],
    [data => { data.root.gap = -1; }, /nonnegative number/],
    [data => { data.root.children[0].id = data.root.id; }, /Duplicate block ID/],
    [data => { data.root.children[0].children = []; }, /cannot own children/],
    [data => { data.root.children[0].data.markdown = []; }, /text payload/],
    [data => {
      let parent = data.root;
      for (let depth = 1; depth <= 65; depth++) {
        const child = { id: "depth-" + depth, kind: "container", layout: "vertical-flow", children: [] };
        parent.children = [child];
        parent = child;
      }
    }, /64 levels of nesting/],
  ];
  for (const [edit, error] of invalidCases) {
    const data = note();
    edit(data);
    assert.throws(() => validateDocument(data), error);
  }
});

test("punctuation typed as literal text cannot acquire Markdown formatting on reopen", () => {
  const schema = parseMarkdown("").type.schema;
  const visual = schema.topNodeType.create(null, [
    schema.nodes.heading.create({ level: 1 }, schema.text("Workshop #")),
    schema.nodes.paragraph.create(null, schema.text("# A literal hash")),
    schema.nodes.paragraph.create(null, schema.text("1) A literal number and </script> &copy;")),
  ]);
  assert.ok(parseMarkdown(serializeMarkdown(visual)).eq(visual));
});

test("typing, a formatting command, and a source change share one undo timeline", () => {
  const data = note();
  const history = new DocumentHistory(data, true);
  const edit = markdown => next => { next.root.children[0].data.markdown = markdown; };
  history.commit(edit("# Revised"), "summary");
  history.commit(edit("# Revised note"), "summary");
  const typed = history.current;
  history.commit(edit("## Revised note"));
  const formatted = history.current;
  history.markSaved(formatted);
  history.commit(edit("## Revised note\n\n**Ready**"));
  assert.equal(history.dirty, true);
  assert.equal(history.undo(), true);
  assert.equal(history.current, formatted);
  assert.equal(history.dirty, false);
  history.undo();
  assert.equal(history.current, typed);
  history.undo();
  assert.equal(history.current, data);
  history.redo();
  assert.equal(history.current, typed);
  assert.throws(() => history.commit(edit(42)), /text payload/);
  assert.equal(history.current, typed);
  assert.equal(history.canRedo, true);
  history.commit(edit("# New branch"));
  assert.equal(history.canRedo, false);
});

test("formatting and permitted links parse while unsafe links and HTML stay text", () => {
  const parsed = parseMarkdown(
    "# Follow-up\n\n**Agenda** and *questions*.\n\n1. Item\n2. [Brief](https://example.com/)\n\n"
      + "[blocked](javascript:alert%281%29) <img src=remote> </script>",
  );
  assert.deepEqual(parsed.content.content.map(node => node.type.name),
    ["heading", "paragraph", "ordered_list", "paragraph"]);
  assert.equal(parsed.child(1).child(0).marks[0].type.name, "strong");
  assert.equal(parsed.child(1).child(2).marks[0].type.name, "em");
  assert.equal(parsed.child(2).child(1).firstChild.firstChild.marks[0].attrs.href, "https://example.com/");
  assert.match(parsed.lastChild.textContent, /javascript:.*<img.*<\/script>/);
  assert.equal(parsed.lastChild.firstChild.marks.length, 0);
});

test("conversion to grid and flow preserves reading order, identity and freeform placement", () => {
  const data = note();
  data.root.children[0].placement = { free: { x: -120, y: 18, width: 200, height: 90 } };
  const placement = structuredClone(data.root.children[0].placement.free);
  const history = new DocumentHistory(data);
  for (const layout of ["freeform", "grid", "horizontal-flow", "freeform"]) {
    history.commit(draft => convertLayout(draft.root, layout));
  }
  assert.deepEqual(history.current.root.children[0].placement.free, placement);
  assert.deepEqual(history.current.root.children.map(child => child.id), ["summary", "checklist"]);
  history.undo();
  assert.equal(history.current.root.layout, "horizontal-flow");
});

test("generic transfer rejects cycles and duplication changes only block identity", () => {
  const data = note();
  const child = data.root.children.shift();
  data.root.children.push({
    id: "outer", kind: "container", layout: "freeform", children: [
      { id: "inner", kind: "container", layout: "grid", children: [child] },
    ],
  });
  const history = new DocumentHistory(data);
  assert.throws(() => history.commit(draft => transferBlocks(draft.root, ["outer"], "inner")), /descendants/);
  assert.equal(history.current, data);
  assert.equal(history.commit(draft => transferBlocks(draft.root, [child.id], data.root.id)), true);
  assert.equal(history.current.root.children.at(-1).id, child.id);
  const shared = { id: "media", type: "image", kind: "content", data: { resource: "one" } };
  const copy = cloneBlock(shared);
  assert.notEqual(copy.id, shared.id);
  assert.equal(copy.data.resource, shared.data.resource);
});

test("Markdown annotations, checklists, and basic tables round-trip", () => {
  const source = [
    "[Route reference](https://example.com/reference)",
    "> Walk the **ridge** before dusk.",
    "~~~js\nconst note = 1;\n~~~",
    "- [x] Mark the north path\n- [ ] Review the slope",
    "| View | Study |\n| :--- | ---: |\n| Ridge | `A-1` |\n| West | Light \\| shade |",
  ].join("\n\n");
  const doc = parseMarkdown(source);
  assert.deepEqual(doc.content.content.map(node => node.type.name),
    ["paragraph", "blockquote", "code_block", "bullet_list", "table"]);
  assert.equal(doc.child(3).firstChild.attrs.checked, true);
  assert.equal(doc.child(3).lastChild.attrs.checked, false);
  assert.ok(parseMarkdown(serializeMarkdown(doc)).eq(doc));
});

test("freeform rotation survives layout conversion", () => {
  const data = note();
  convertLayout(data.root, "freeform");
  const first = data.root.children[0];
  first.placement.free.rotation = 35;
  const original = structuredClone(first.placement.free);
  convertLayout(data.root, "grid");
  convertLayout(data.root, "freeform");
  assert.deepEqual(first.placement.free, original);
  assert.equal(validateDocument(data), data);
});

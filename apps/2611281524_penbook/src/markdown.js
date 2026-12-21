import MarkdownIt from "markdown-it";
import { Schema, DOMSerializer } from "prosemirror-model";
import {
  defaultMarkdownParser, defaultMarkdownSerializer, MarkdownParser, MarkdownSerializer,
} from "prosemirror-markdown";
import { EditorState, Selection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { baseKeymap, setBlockType, toggleMark, wrapIn } from "prosemirror-commands";
import { keymap } from "prosemirror-keymap";
import { liftListItem, sinkListItem, splitListItem, wrapInList } from "prosemirror-schema-list";

function safeLink(href) {
  if (!href || /[\u0000-\u0020\u007f]/u.test(href)) return false;
  return /^(?:https?:\/\/|mailto:|#)/iu.test(href);
}

const base = defaultMarkdownParser.schema;
const link = base.marks.link.spec;
const schema = new Schema({
  nodes: base.spec.nodes.remove("image")
    .update("heading", { ...base.nodes.heading.spec, content: "inline*" })
    .update("list_item", {
      ...base.nodes.list_item.spec, attrs: { checked: { default: null } },
      parseDOM: [{ tag: "li", getAttrs: node => ({ checked: node.hasAttribute("data-task") ? node.dataset.task === "true" : null }) }],
      toDOM: node => ["li", node.attrs.checked === null ? {} : { "data-task": String(node.attrs.checked) }, 0],
    })
    .append({
      table: { group: "block", content: "table_row+", isolating: true, parseDOM: [{ tag: "table" }], toDOM: () => ["table", ["tbody", 0]] },
      table_row: { content: "table_cell+", parseDOM: [{ tag: "tr" }], toDOM: () => ["tr", 0] },
      table_cell: {
        content: "text*", isolating: true, attrs: { header: { default: false }, align: { default: "" } },
        parseDOM: ["th", "td"].map(tag => ({ tag, getAttrs: node => ({
          header: tag === "th", align: tableAlignment(node.style.textAlign),
        }) })),
        toDOM: node => [node.attrs.header ? "th" : "td",
          node.attrs.align ? { style: "text-align:" + tableAlignment(node.attrs.align) } : {}, 0],
      },
    }),
  marks: base.spec.marks.update("link", {
    ...link,
    parseDOM: [{
      tag: "a[href]",
      getAttrs(element) {
        const href = element.getAttribute("href");
        return safeLink(href) ? { href, title: element.getAttribute("title") } : false;
      },
    }],
    toDOM(mark) {
      return safeLink(mark.attrs.href) ? ["a", mark.attrs, 0] : ["span", 0];
    },
  }),
});

function tableAlignment(value) {
  return ["left", "center", "right"].includes(value) ? value : "";
}

const tokenizer = new MarkdownIt("commonmark", { html: false }).enable("table");
tokenizer.validateLink = safeLink;
tokenizer.core.ruler.after("inline", "penbook_tasks", ({ tokens }) => {
  for (let index = 0; index < tokens.length - 2; index++) {
    if (tokens[index].type !== "list_item_open" || tokens[index + 1].type !== "paragraph_open") continue;
    const token = tokens[index + 2].children?.[0];
    const marker = /^\[([ xX])\](?:[ \t]+|$)/.exec(token?.type === "text" ? token.content : "");
    const raw = tokens[index + 2].content;
    if (!marker || raw.startsWith("\\")) continue;
    tokens[index].attrSet("checked", String(marker[1] !== " "));
    token.content = token.content.slice(marker[0].length);
  }
});
const tokens = { ...defaultMarkdownParser.tokens };
delete tokens.image;
const parserTokenizer = Object.create(tokenizer);
parserTokenizer.parse = (markdown, env) => {
  const parsed = tokenizer.parse(markdown, env);
  for (const token of parsed) {
    if (!token.children) continue;
    for (const child of token.children) {
      if (child.type !== "image") continue;
      child.type = "text";
      child.content = child.content ? "[Image: " + child.content + "]" : "[Inline image]";
    }
  }
  return parsed;
};
const cell = header => ({ node: "table_cell", getAttrs: token => ({
  header, align: tableAlignment((token.attrGet("style") ?? "").replace("text-align:", "")),
}) });
const parser = new MarkdownParser(schema, parserTokenizer, {
  ...tokens,
  list_item: { block: "list_item", getAttrs: token => ({
    checked: token.attrGet("checked") === null ? null : token.attrGet("checked") === "true",
  }) },
  table: { block: "table" }, thead: { ignore: true }, tbody: { ignore: true }, tr: { block: "table_row" },
  th: { ...cell(true), block: "table_cell" }, td: { ...cell(false), block: "table_cell" },
});

const serializer = new MarkdownSerializer({
  ...defaultMarkdownSerializer.nodes,
  list_item(state, node) {
    if (node.attrs.checked === null) {
      state.renderContent(node);
      return;
    }
    state.write(node.attrs.checked ? "[x] " : "[ ] ");
    state.renderContent(node);
  },
  table(state, node) {
    const width = node.firstChild.childCount;
    node.forEach((row, _, index) => {
      const values = [];
      for (let column = 0; column < width; column++) {
        const cell = row.maybeChild(column);
        const paragraph = schema.nodes.paragraph.create(null, cell?.content);
        const content = serializer.serialize(schema.topNodeType.create(null, paragraph))
          .replace(/(?<!\\)\|/g, "\\|").replace(/\\?\n/g, " ");
        values.push(content);
      }
      state.write("| " + values.join(" | ") + " |\n");
      if (!index) {
        const align = Array.from({ length: width }, (_, column) =>
          ({ left: ":---", center: ":---:", right: "---:" })[row.child(column).attrs.align] ?? "---");
        state.write("| " + align.join(" | ") + " |\n");
      }
    });
    state.closeBlock(node);
  },
}, defaultMarkdownSerializer.marks, {
  escapeExtraCharacters: /[<>&]|(?<!\\)#|(?<=\d)\)/g,
});

function requiresSource(source) {
  const env = {};
  const tokens = tokenizer.parse(source, env);
  return !!env.references || tokens.some(token => token.children?.some(child => child.type === "image")
    || (["td_open", "th_open"].includes(token.type) && token.attrGet("style")
      && !tableAlignment(token.attrGet("style").replace("text-align:", ""))));
}
const dom = DOMSerializer.fromSchema(schema);

export function parseMarkdown(markdown) {
  return parser.parse(markdown);
}

export function serializeMarkdown(doc) {
  return serializer.serialize(doc);
}

const commands = [
  ...[["Paragraph", schema.nodes.paragraph], ["Heading 1", schema.nodes.heading, { level: 1 }],
    ["Heading 2", schema.nodes.heading, { level: 2 }], ["Heading 3", schema.nodes.heading, { level: 3 }],
    ["Code block", schema.nodes.code_block]].map(([label, type, attrs]) => [
    label, setBlockType(type, attrs), ({ selection }) =>
      selection.$from.parent === selection.$to.parent && selection.$from.parent.hasMarkup(type, attrs),
  ]),
  ...[["Bold", schema.marks.strong], ["Italic", schema.marks.em], ["Inline code", schema.marks.code]].map(([label, type]) => [
    label, toggleMark(type), ({ selection, storedMarks, doc }) => selection.empty
      ? !!type.isInSet(storedMarks ?? selection.$from.marks())
      : doc.rangeHasMark(selection.from, selection.to, type),
  ]),
  ["Quote", wrapIn(schema.nodes.blockquote)],
  ["Bullet list", wrapInList(schema.nodes.bullet_list)],
  ["Numbered list", wrapInList(schema.nodes.ordered_list)],
  ["Checklist", (state, dispatch) => wrapInList(schema.nodes.bullet_list, { tight: true })(state, transaction => {
    transaction.doc.descendants((node, pos) => {
      if (node.type === schema.nodes.list_item && pos <= transaction.selection.from
        && pos + node.nodeSize >= transaction.selection.to) transaction.setNodeMarkup(pos, undefined, { checked: false });
    });
    dispatch(transaction);
  })],
  ["Toggle checked", (state, dispatch) => {
    const { $from } = state.selection;
    for (let depth = $from.depth; depth > 0; depth--) {
      const item = $from.node(depth);
      if (item.type !== schema.nodes.list_item) continue;
      dispatch(state.tr.setNodeMarkup($from.before(depth), undefined, { ...item.attrs, checked: !item.attrs.checked }));
      return true;
    }
    return false;
  }],
  ["Insert table", (state, dispatch) => {
    const { table, table_row: row, table_cell: cell } = schema.nodes;
    dispatch(state.tr.replaceSelectionWith(table.create(null, [
      row.create(null, ["Heading", "Heading"].map(text => cell.create({ header: true }, schema.text(text)))),
      row.create(null, [cell.create(), cell.create()]),
    ])));
    return true;
  }],
  ["Add table row", (state, dispatch) => {
    const { $from } = state.selection;
    for (let depth = $from.depth; depth > 0; depth--) {
      const table = $from.node(depth);
      if (table.type !== schema.nodes.table) continue;
      const cells = Array.from({ length: table.firstChild.childCount }, (_, index) =>
        schema.nodes.table_cell.create({ align: table.firstChild.child(index).attrs.align }));
      dispatch(state.tr.insert($from.end(depth), schema.nodes.table_row.create(null, cells)));
      return true;
    }
    return false;
  }],
  ["Link", (state, dispatch) => {
    const href = prompt("Link URL (https, http, mailto, or #)");
    if (!safeLink(href)) return false;
    const { from, to, empty } = state.selection;
    const mark = schema.marks.link.create({ href });
    dispatch(empty ? state.tr.insert(from, schema.text(href, [mark])) : state.tr.addMark(from, to, mark));
    return true;
  }],
  ["Remove link", (state, dispatch) => {
    const { from, to } = state.selection;
    dispatch(state.tr.removeMark(from, to, schema.marks.link).removeStoredMark(schema.marks.link));
    return true;
  }],
];

export const markdownModule = {
  label: "Text",
  create: () => ({ markdown: "" }),
  sourceLabel: "Markdown",
  validate(data) {
    if (typeof data.markdown !== "string") throw new Error("A Markdown block needs a text payload.");
  },
  readSource: data => data.markdown,
  writeSource: (data, markdown) => { data.markdown = markdown; },
  present(data) {
    return dom.serializeFragment(parseMarkdown(data.markdown).content);
  },
  mountEditor(host, data, { commit, activate, undo, redo, endTyping, editSource, selection, rememberSelection, refreshTools = () => {} }) {
    let markdown = data.markdown;
    let formatting = false;
    let locked = requiresSource(markdown);
    const fallback = document.createElement("button");
    fallback.className = "source-fallback";
    fallback.textContent = "This Markdown uses source-only syntax. Edit source";
    fallback.hidden = !locked;
    fallback.onclick = editSource;
    host.append(fallback);
    const keys = keymap({
      "Mod-b": formatKey(toggleMark(schema.marks.strong)),
      "Mod-i": formatKey(toggleMark(schema.marks.em)),
      "Mod-e": formatKey(toggleMark(schema.marks.code)),
      Enter: splitListItem(schema.nodes.list_item),
      Tab: sinkListItem(schema.nodes.list_item),
      "Shift-Tab": liftListItem(schema.nodes.list_item),
      "Mod-z": () => { undo(); return true; },
      "Shift-Mod-z": () => { redo(); return true; },
      "Mod-y": () => { redo(); return true; },
    });
    function createState(source, caret) {
      const doc = parseMarkdown(source);
      let previous;
      if (caret) {
        try { previous = Selection.fromJSON(doc, caret); }
        catch { /* If source shortened, use the default selection. */ }
      }
      return EditorState.create({ doc, selection: previous, plugins: [keys, keymap(baseKeymap)] });
    }
    const editor = new EditorView(host, {
      state: createState(markdown, selection),
      editable: () => !locked,
      handleTextInput(view, from, to, text) {
        if (locked || view.composing || text !== " " || from !== to) return false;
        const { $from } = view.state.selection;
        const start = $from.start();
        const match = /^(#{1,6}|>)$/.exec($from.parent.textBetween(0, $from.parentOffset));
        if (!match || $from.parent.type !== schema.nodes.paragraph) return false;
        const tr = view.state.tr.delete(start, from);
        if (match[1] !== ">") {
          tr.setBlockType(start, start, schema.nodes.heading, { level: match[1].length });
        } else {
          const range = tr.doc.resolve(start).blockRange();
          if (!range) return false;
          tr.wrap(range, [{ type: schema.nodes.blockquote }]);
        }
        formatKey((_, dispatch) => dispatch(tr))(view.state, view.dispatch, view);
        return true;
      },
      attributes: { "aria-label": "Styled text", "aria-multiline": "true", role: "textbox" },
      handleDOMEvents: {
        focus: () => { activate(); return false; },
        blur: () => { endTyping(); return false; },
        beforeinput: (_view, event) => {
          if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
            event.preventDefault();
            if (event.inputType === "historyUndo") undo();
            else redo();
            return true;
          }
          return false;
        },
      },
      handleClickOn: (_view, _pos, _node, _nodePos, event) => {
        if (!event.target.closest("a")) return false;
        event.preventDefault();
        return false;
      },
      dispatchTransaction(transaction) {
        const next = editor.state.apply(transaction);
        if (transaction.docChanged) {
          if (locked) return;
          const source = serializeMarkdown(next.doc);
          if (!commit(source, !formatting)) {
            editor.updateState(createState(markdown));
            return;
          }
          markdown = source;
        } else if (transaction.selectionSet) {
          endTyping();
        }
        editor.updateState(next);
        refreshTools();
      },
    });

    function formatKey(command) {
      return (state, dispatch, view) => {
        endTyping();
        formatting = true;
        try { return command(state, dispatch, view); }
        finally { formatting = false; }
      };
    }

    return {
      get controls() { return locked ? [] : commands.map(([label, command, selected]) => ({
        label,
        group: ["Paragraph", "Heading 1", "Heading 2", "Bold", "Italic", "Link"].includes(label) ? undefined : "Format",
        selected: selected && (() => selected(editor.state)),
        run() {
          formatKey(command)(editor.state, editor.dispatch, editor);
          editor.focus();
        },
      })); },
      sync(data) {
        if (data.markdown === markdown) return;
        markdown = data.markdown;
        locked = requiresSource(markdown);
        fallback.hidden = !locked;
        editor.updateState(createState(markdown, editor.state.selection.toJSON()));
        refreshTools();
      },
      focus: () => editor.focus(),
      destroy() { rememberSelection?.(editor.state.selection.toJSON()); editor.destroy(); },
    };
  },
};

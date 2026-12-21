import { Compartment, EditorState, Transaction } from '@codemirror/state';
import { basicSetup, EditorView } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { foldAll, HighlightStyle, syntaxHighlighting, unfoldAll } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { ChevronsDownUp, ChevronsUpDown, WrapText } from 'lucide';
import { el, iconButton } from './dom.js';

const codeColors = syntaxHighlighting(HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword], color: 'var(--syntax-keyword)' },
  { tag: [tags.string, tags.regexp], color: 'var(--syntax-string)' },
  { tag: [tags.number, tags.bool, tags.null, tags.propertyName], color: 'var(--syntax-literal)' },
  { tag: tags.comment, color: 'var(--muted)', fontStyle: 'italic' },
]));

const lineSeparator = (text) => text.includes('\r\n') ? '\r\n' : '\n';
const normalized = (text) => text.replace(/\r\n?/g, '\n');

export function sourceEditor(onEdit) {
  const host = el('div', 'code-host');
  const wrapSetting = new Compartment();
  const access = new Compartment();
  const extensions = new Compartment();
  const collapse = iconButton(ChevronsDownUp, 'Collapse all', () => view && foldAll(view));
  const expand = iconButton(ChevronsUpDown, 'Expand all', () => view && unfoldAll(view));
  const wrapKey = 'archbook:editor-wrap';
  let wrapped = false;
  try { wrapped = localStorage.getItem(wrapKey) === 'true'; } catch {}
  const wrap = iconButton(WrapText, 'Word Wrap', toggleWrap);
  const wrapExtension = () => wrapped ? EditorView.lineWrapping : [];
  function toggleWrap() {
    wrapped = !wrapped;
    try { localStorage.setItem(wrapKey, String(wrapped)); } catch {}
    wrap.setAttribute('aria-pressed', wrapped);
    view?.dispatch({ effects: wrapSetting.reconfigure(wrapExtension()) });
  }
  wrap.setAttribute('aria-pressed', wrapped);
  let active, options;
  let view;
  const editable = readOnly => [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly),
    EditorView.contentAttributes.of({ 'aria-label': 'Source editor', 'aria-readonly': String(readOnly) })];
  function update(next) {
    collapse.hidden = expand.hidden = !next?.json;
    wrap.disabled = !next;
    if (active !== next?.key) {
      active = next?.key;
      view?.destroy();
      view = undefined;
      if (next) {
        const language = next.json ? json() : /\.m?js$/i.test(next.path) ? javascript() : [];
        view = new EditorView({ parent: host, doc: normalized(next.text), extensions: [
          basicSetup, codeColors, language, access.of(editable(next.readOnly)), extensions.of(next.extensions),
          wrapSetting.of(wrapExtension()), EditorView.updateListener.of((change) => {
            if (!change.docChanged || change.transactions.some(tr => tr.annotation(Transaction.addToHistory) === false)) return;
            onEdit(change.state.sliceDoc().replaceAll('\n', lineSeparator(options.text)));
          }),
        ] });
      }
    } else if (view) {
      const effects = [];
      if (next.readOnly !== options.readOnly) effects.push(access.reconfigure(editable(next.readOnly)));
      if (next.extensions !== options.extensions) effects.push(extensions.reconfigure(next.extensions));
      const text = normalized(next.text);
      const changes = text === view.state.sliceDoc() ? undefined : { from: 0, to: view.state.doc.length, insert: text };
      if (effects.length || changes) view.dispatch({ effects, changes, annotations: Transaction.addToHistory.of(false) });
    }
    options = next;
    if (view && Number.isInteger(next.line)) {
      const { from } = view.state.doc.line(Math.min(Math.max(1, next.line), view.state.doc.lines));
      view.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: 'center' }) });
      view.focus();
    }
  }
  return { host, actions: [wrap, collapse, expand], update };
}

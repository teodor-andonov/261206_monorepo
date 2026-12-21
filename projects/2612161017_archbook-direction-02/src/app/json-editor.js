import { syntaxTree } from '@codemirror/language';
import { Decoration, ViewPlugin, WidgetType } from '@codemirror/view';

function readNode(state, node) {
  try { return JSON.parse(state.sliceDoc(node.from, node.to)); }
  catch { return undefined; }
}

class ReferenceButton extends WidgetType {
  constructor(reference, code, follow) {
    super();
    Object.assign(this, { reference, code, follow });
  }
  eq(other) {
    return this.reference === other.reference && this.code === other.code && this.follow === other.follow;
  }
  toDOM() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cm-json-reference';
    button.textContent = this.code ? '!' : '↗';
    button.title = this.code ? this.code + ': ' + this.reference : 'Follow ' + this.reference;
    button.setAttribute('aria-label', button.title);
    button.onclick = () => this.follow({ $ref: this.reference }, this.code);
    return button;
  }
}

export function jsonEditor({ resolve, follow, locked }) {
  function decorate(view) {
    const { state } = view;
    const ranges = [];
    const tree = syntaxTree(state);
    tree.iterate({ enter({ name, node }) {
      if (name !== 'Property') return;
      const key = node.getChild('PropertyName');
      if (!key) return;
      const property = readNode(state, key);
      if (locked && node.parent?.parent?.name === 'JsonText') {
        const generated = locked(property);
        ranges.push(Decoration.mark({ class: generated ? 'cm-json-generated' : 'cm-json-authored',
          attributes: { title: generated ? 'Read-only' : 'Authored' } }).range(key.from, key.to));
      }
      if (property !== '$ref') return;
      const value = node.lastChild;
      if (value?.name !== 'String') return;
      const reference = readNode(state, value);
      if (typeof reference !== 'string') return;
      const singleProperty = node.parent.getChildren('Property').length === 1;
      const code = singleProperty ? resolve({ $ref: reference }).code : 'invalid-reference';
      ranges.push(Decoration.mark({ class: code ? 'cm-json-unresolved' : 'cm-json-linked' }).range(value.from, value.to));
      ranges.push(Decoration.widget({ widget: new ReferenceButton(reference, code, follow), side: 1 }).range(value.to));
    } });
    return Decoration.set(ranges, true);
  }
  return ViewPlugin.fromClass(class {
    constructor(view) { this.decorations = decorate(view); }
    update(update) {
      if (update.docChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) this.decorations = decorate(update.view);
    }
  }, { decorations: plugin => plugin.decorations });
}

import { EditorView, basicSetup } from 'codemirror';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { HighlightStyle, syntaxHighlighting, StreamLanguage } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { keymap } from '@codemirror/view';

const colors = HighlightStyle.define([
  {tag: [tags.propertyName, tags.attributeName], color: 'var(--code-key)'},
  {tag: [tags.string, tags.special(tags.string)], color: 'var(--code-string)'},
  {tag: [tags.number, tags.bool, tags.null, tags.atom], color: 'var(--code-number)'},
  {tag: [tags.comment, tags.lineComment], color: 'var(--muted)', fontStyle: 'italic'},
  {tag: [tags.keyword, tags.meta, tags.labelName, tags.typeName, tags.variableName], color: 'var(--code-ref)'}
]);
const theme = EditorView.theme({
  '&': {height: '100%', backgroundColor:'var(--paper)', color:'var(--ink)', fontSize:'12px'},
  '.cm-scroller': {fontFamily:'ui-monospace,SFMono-Regular,Consolas,monospace', lineHeight:'1.55', overflow:'auto'},
  '.cm-content': {caretColor:'var(--ink)', padding:'10px 0'},
  '.cm-gutters': {backgroundColor:'var(--panel)', color:'var(--muted)', borderRight:'1px solid var(--line)'},
  '.cm-activeLine, .cm-activeLineGutter': {backgroundColor:'var(--code-active)'},
  '&.cm-focused': {outline:'none'},
  '.cm-cursor, .cm-dropCursor': {borderLeftColor:'var(--ink)'},
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {backgroundColor:'var(--code-selection)'}
});
// Hjson and TOON do not use the strict JSON grammar. This lightweight
// display lexer highlights common constructs without claiming syntax validation.
function relaxedLanguage(key){
  return StreamLanguage.define({
    startState:()=>({block:false,multi:false}),
    token(s,state){
      if(state.block){if(s.skipTo('*/')){s.match('*/');state.block=false}else s.skipToEnd();return 'comment'}
      if(state.multi){if(s.skipTo("'''")){s.match("'''");state.multi=false}else s.skipToEnd();return 'string'}
      if(s.eatSpace())return null;
      if(s.match('//')||(key==='hjson'&&s.match('#'))){s.skipToEnd();return 'comment'}
      if(s.match('/*')){state.block=true;return 'comment'}
      if(key==='hjson'&&s.match("'''")){state.multi=true;return 'string'}
      if(s.match(/"(?:\\.|[^"\\])*"?/u)||s.match(/'(?:\\.|[^'\\])*'?/u))return /^\s*:/.test(s.string.slice(s.pos))?'propertyName':'string';
      if(s.match(/(?:[\w.$-]+)(?=\s*(?:\[\d*[^\]]*\])?(?:\{[^}]*\})?:)/u))return 'propertyName';
      if(s.match(/[-+]?(?:0[xX][0-9a-fA-F]+|\d*\.\d+|\d+)(?:[eE][-+]?\d+)?\b/u))return 'number';
      if(s.match(/(?:true|false|null|Infinity|NaN)\b/u))return 'atom';
      if(s.match(/[{}\[\],:|]/u))return 'punctuation';
      if(s.match(/[^\s{}\[\],:|]+/u))return 'string';
      s.next();return null;
    }
  })
}
function language(key){return ['json','jsonids','jsontable'].includes(key)?json():key==='yaml'?yaml():relaxedLanguage(key)}
export function sourceEditor(key, host, onInput, onApply) {
  let changing = false;
  const view = new EditorView({parent:host, doc:'', extensions:[
    keymap.of([{key:'Mod-Enter',run:()=>{onApply();return true;}}]),
    basicSetup, language(key), syntaxHighlighting(colors), theme,
    EditorView.contentAttributes.of({'aria-label':key.toUpperCase()+' source',spellcheck:'false'}),
    EditorView.updateListener.of(u=>{if(u.docChanged&&!changing)onInput()})
  ]});
  return {
    requestMeasure(){view.requestMeasure()},
    get value(){return view.state.doc.toString()},
    set value(text){if(text===view.state.doc.toString())return;changing=true;try{view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text}})}finally{changing=false}}
  };
}

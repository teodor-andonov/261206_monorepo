import {schema} from './editor.js';
export function readPlainText(text){
 return schema.nodes.doc.create(null,text.replace(/\r\n?/g,'\n').split('\n').map(s=>schema.nodes.paragraph.create(null,s?schema.text(s):null)));
}
export function exportPlainText(doc,lineEnding='\n'){
 const plain=doc.childCount>0&&doc.content.content.every(n=>n.type===schema.nodes.paragraph&&n.content.content.every(c=>c.isText&&!c.marks.length));
 const text=plain?doc.content.content.map(n=>n.textContent).join('\n'):doc.textBetween(0,doc.content.size,'\n',n=>n.type.name==='image_block'?'[Image'+(n.attrs.alt?': '+n.attrs.alt:'')+']':n.type.name==='hard_break'?'\n':'');
 return {text,plain,blob:new Blob([text.replace(/\n/g,lineEnding)],{type:'text/plain;charset=utf-8'})};
}

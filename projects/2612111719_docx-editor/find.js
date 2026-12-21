import {Plugin,PluginKey,TextSelection} from 'prosemirror-state';
import {Decoration,DecorationSet} from 'prosemirror-view';
import {closeHistory} from 'prosemirror-history';
import {revealSection} from './sections.js';
export const findKey=new PluginKey('find-replace');
export function findMatches(doc,query,matchCase=false){
  if(!query)return [];
  const pattern=query.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
  const re=new RegExp(pattern,matchCase?'gu':'giu'),matches=[];
  doc.descendants((node,pos)=>{
    if(!node.isTextblock)return;
    let text='',offset=pos+1;
    const scan=()=>{re.lastIndex=0;for(const m of text.matchAll(re))matches.push({from:offset+m.index,to:offset+m.index+m[0].length});text=''};
    node.forEach((n,at)=>{if(n.isText){if(!text)offset=pos+1+at;text+=n.text}else scan()});scan();
    return false;
  });
  return matches;
}
export function findPlugin(){
  return new Plugin({key:findKey,state:{init:()=>({query:'',matchCase:false,index:0,matches:[]}),apply(tr,old){
    const meta=tr.getMeta(findKey);if(!meta&&!tr.docChanged)return old;
    const next={...old,...meta};next.matches=findMatches(tr.doc,next.query,next.matchCase);
    next.index=Math.max(0,Math.min(next.index,next.matches.length-1));return next;
  }},props:{decorations(state){const f=findKey.getState(state);return DecorationSet.create(state.doc,f.matches.map((m,i)=>Decoration.inline(m.from,m.to,{class:i===f.index?'find-current':'find-match'})))}}});
}
export function searchDocument(view,query,matchCase=false){
  view.dispatch(view.state.tr.setMeta(findKey,{query,matchCase,index:0}).setMeta('addToHistory',false));
}
export function navigateMatch(view,delta=0){
  const f=findKey.getState(view.state);if(!f.matches.length)return false;
  const index=(f.index+delta+f.matches.length)%f.matches.length,m=f.matches[index];
  revealSection(view,m.from);
  view.dispatch(view.state.tr.setMeta(findKey,{index}).setSelection(TextSelection.create(view.state.doc,m.from,m.to)).setMeta('addToHistory',false).scrollIntoView());
  return true;
}
export function replaceMatches(view,text,all=false){
  const f=findKey.getState(view.state);if(!f.matches.length)return false;
  const selected=all?f.matches:[f.matches[f.index]],tr=closeHistory(view.state.tr);
  for(const m of [...selected].reverse()){
    if(text)tr.replaceWith(m.from,m.to,view.state.schema.text(text,view.state.doc.resolve(m.from).marksAcross(view.state.doc.resolve(m.to))||[]));
    else tr.delete(m.from,m.to);
  }
  tr.setMeta(findKey,{index:all?0:f.index});view.dispatch(tr);return true;
}

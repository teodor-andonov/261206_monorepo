import {Plugin,TextSelection,Selection} from 'prosemirror-state';
import {DOMParser as PMParser,Slice} from 'prosemirror-model';
import {closeHistory} from 'prosemirror-history';
import {safeHref} from './links.js';
import {languageName,dataToBytes} from './images.js';
const inlinePattern=/(\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|==([^=\n]+)==|`([^`\n]+)`|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]\n]+)\]\(([^)\s]+)\))/g;
function inlineParts(text){
  const re=new RegExp(inlinePattern.source,'g'),parts=[];let end=0;
  for(const m of text.matchAll(re)){
    if(m.index>0&&text[m.index-1]==='\\')continue;
    // Captures: whole, bold *, bold _, strike, highlight, code, em *, em _, link label, URL.
    const kind=m[2]||m[3]?'strong':m[4]?'s':m[5]?'mark':m[6]?'code':m[7]||m[8]?'em':'a';
    if(kind==='a'&&!safeHref(m[10]))continue;
    if((m[7]||m[8])&&m.index>0&&(text[m.index-1]===m[0][0]||(m[8]&&/\w/.test(text[m.index-1]))))continue;
    if(end<m.index)parts.push({text:text.slice(end,m.index)});
    parts.push({tag:kind,text:m[2]||m[3]||m[4]||m[5]||m[6]||m[7]||m[8]||m[9],href:kind==='a'?safeHref(m[10]):null});
    end=m.index+m[0].length;
  }
  if(end<text.length)parts.push({text:text.slice(end)});
  return parts;
}
function appendInline(target,text){
  for(const p of inlineParts(text)){
    if(!p.tag)target.append(document.createTextNode(p.text.replace(/\\([\\*_\x60\[\]~=>#-])/g,'$1')));
    else{
      const n=document.createElement(p.tag);
      if(p.href)n.setAttribute('href',p.href);
      if(p.tag==='code')n.textContent=p.text;else appendInline(n,p.text);
      target.append(n);
    }
  }
}
const heading=/^(#{1,6})[ \t]+(.+)$/;
const list=/^([ \t]*)(?:([-+*])|(\d+)[.)])[ \t]+(?:\[([ xX])\][ \t]+)?(.*)$/;
const divider=/^\s*(?:---+|\*\*\*+|___+)\s*$/;
const fence=/^\s*\x60{3,}[^`]*$/;
export function looksLikeMarkdown(text){
  return text.split(/\r?\n/).some(l=>heading.test(l)||list.test(l)||divider.test(l)||fence.test(l)||/^>\s/.test(l)||inlineParts(l).some(p=>p.tag));
}
function indentation(s){return s.replace(/\t/g,'    ').length}
export function markdownFragment(text){
  const lines=text.replace(/\r\n?/g,'\n').split('\n'),root=document.createDocumentFragment();let i=0;
  function p(text,tag='p'){const n=document.createElement(tag);appendInline(n,text);return n}
  function parseList(target,base){
    let current=null,type='',indent=base,last=null;
    while(i<lines.length){
      const m=lines[i].match(list);
      if(!m)break;
      const depth=indentation(m[1]);if(depth<base)break;
      if(depth>base){if(!last)break;parseList(last,depth);continue}
      const t=m[4]!==undefined?'task':m[3]?'ol':'ul';
      if(t!==type||!current){
        current=document.createElement(t==='ol'?'ol':'ul');type=t;target.append(current);
        if(t==='task')current.setAttribute('data-task-list','');
        if(t==='ol'&&Number(m[3])!==1)current.setAttribute('start',m[3]);
      }
      last=document.createElement('li');if(t==='task')last.setAttribute('data-checked',String(m[4].toLowerCase()==='x'));
      last.append(p(m[5]));current.append(last);i++;
    }
  }
  while(i<lines.length){
    const line=lines[i];if(!line.trim()){i++;continue}
    const h=line.match(heading),m=line.match(list);
    if(fence.test(line)){
      i++;const code=[];
      while(i<lines.length&&!/^\s*\x60{3,}\s*$/.test(lines[i]))code.push(lines[i++]);
      if(i<lines.length)i++;
      const pre=document.createElement('pre'),c=document.createElement('code');pre.setAttribute('data-language',languageName(line.trim().replace(/^\x60+/,'')));c.textContent=code.join('\n');pre.append(c);root.append(pre);
    }else if(h){root.append(p(h[2],'h'+h[1].length));i++}
    else if(divider.test(line)){root.append(document.createElement('hr'));i++}
    else if(m){parseList(root,indentation(m[1]))}
    else if(/^>\s?/.test(line)){
      const q=document.createElement('blockquote');
      while(i<lines.length&&/^>\s?/.test(lines[i]))q.append(p(lines[i++].replace(/^>\s?/,'')));
      root.append(q);
    }else{root.append(p(line));i++}
  }
  return root;
}
const allowed=new Set('P DIV SPAN H1 H2 H3 H4 H5 H6 B STRONG I EM U S STRIKE DEL MARK CODE PRE SUP SUB A BR HR UL OL LI BLOCKQUOTE FIGURE FIGCAPTION IMG TABLE TBODY THEAD TFOOT TR TD TH'.split(' '));
export function sanitizeHTML(html){
  const template=document.createElement('template');template.innerHTML=html;
  for(const node of [...template.content.querySelectorAll('*')]){
    if(!allowed.has(node.tagName)){
      if(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','IMG','SVG','MATH','LINK','META','VIDEO','AUDIO','FORM','INPUT','BUTTON'].includes(node.tagName))node.remove();
      else node.replaceWith(...node.childNodes);
      continue;
    }
    if(node.tagName==='IMG'&&(!node.closest('figure[data-image]')||!dataToBytes(node.getAttribute('src')))){node.remove();continue}
    if(node.tagName==='FIGURE'&&!node.hasAttribute('data-image')){node.replaceWith(...node.childNodes);continue}
    const href=node.tagName==='A'?safeHref(node.getAttribute('href')):null;
    const style=node.style;const styles=[];
    if(style.fontWeight==='bold'||Number(style.fontWeight)>=600)styles.push('font-weight:bold');
    if(style.fontStyle==='italic')styles.push('font-style:italic');
    if(/underline/.test(style.textDecoration))styles.push('text-decoration:underline');
    if(/line-through/.test(style.textDecoration))styles.push('text-decoration:line-through');
    if(style.backgroundColor&&style.backgroundColor!=='transparent')styles.push('background-color:yellow');
    const attrs={};
    if(node.tagName==='PRE')attrs['data-language']=languageName(node.getAttribute('data-language')||node.querySelector('code')?.className.replace(/^language-/,''));
    if(node.tagName==='FIGURE'){attrs['data-image']='';attrs['data-align']=node.getAttribute('data-align')||'center'}
    if(node.tagName==='IMG')for(const k of ['src','width','height','alt'])if(node.hasAttribute(k))attrs[k]=node.getAttribute(k);
    for(const name of ['start','colspan','rowspan','data-task-list','data-checked'])if(node.hasAttribute(name)){
      const value=node.getAttribute(name);
      if(['colspan','rowspan'].includes(name)){const n=Number(value);if(Number.isInteger(n)&&n>=1&&n<=100)attrs[name]=String(n)}
      else if(name==='start'){const n=Number(value);if(Number.isSafeInteger(n)&&n>=1)attrs[name]=String(n)}
      else attrs[name]=value;
    }
    for(const at of [...node.attributes])node.removeAttribute(at.name);
    if(href)node.setAttribute('href',href);
    if(styles.length)node.setAttribute('style',styles.join(';'));
    for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);
  }
  return template.innerHTML;
}
function markerNode(schema,text){
  const n=schema.nodes;
  const h=text.match(/^(#{1,6}) $/),o=text.match(/^(\d+)[.)] $/),task=text.match(/^[-+*] \[([ xX])\] $/);
  if(h)return n.heading.create({level:h[1].length});
  if(/^[-+*] $/.test(text))return n.bullet_list.create(null,n.list_item.createAndFill());
  if(o)return n.ordered_list.create({order:Number(o[1])||1},n.list_item.createAndFill());
  if(task)return n.task_list.create(null,n.list_item.create({checked:task[1].toLowerCase()==='x'},n.paragraph.create()));
  if(text==='> ')return n.blockquote.create(null,n.paragraph.create());
  if(text==='---')return n.horizontal_rule.create();
  if(text==='\x60\x60\x60')return n.code_block.create();
  return null;
}
export function markdownInput(view,from,to,text){
  const state=view.state,schema=state.schema,{$from}=state.selection;
  if(view.composing||from!==to||!$from.parent.isTextblock||$from.parent.type===schema.nodes.code_block||$from.pos!==from)return false;
  const before=$from.parent.textBetween(0,$from.parentOffset,'','\ufffc');
  const after=before+text,atEnd=$from.parentOffset===$from.parent.content.size;
  if(!atEnd)return false;
  const inTaskMarker=after.match(/^\[([ xX])\] $/);
  if(inTaskMarker&&$from.depth===3&&$from.node(1).type===schema.nodes.bullet_list&&$from.node(1).childCount===1){
    view.dispatch(state.tr.insertText(text,from,to));
    const tr=closeHistory(view.state.tr).delete($from.start(),from+text.length);
    tr.setNodeMarkup($from.before(1),schema.nodes.task_list).setNodeMarkup($from.before(2),null,{checked:inTaskMarker[1].toLowerCase()==='x'});
    view.dispatch(tr);return true;
  }
  const block=$from.depth===1&&$from.parent.type===schema.nodes.paragraph?markerNode(schema,after):null;
  if(block){
    view.dispatch(state.tr.insertText(text,from,to));
    const tr=closeHistory(view.state.tr),start=$from.before(1),end=start+view.state.doc.nodeAt(start).nodeSize;
    if(block.type===schema.nodes.horizontal_rule){
      tr.replaceWith(start,end,[block,schema.nodes.paragraph.create()]);tr.setSelection(TextSelection.create(tr.doc,start+block.nodeSize+1));
    }else{tr.replaceWith(start,end,block);tr.setSelection(Selection.near(tr.doc.resolve(start+1),1))}
    view.dispatch(tr);return true;
  }
  const matches=[...after.matchAll(new RegExp(inlinePattern.source,'g'))];
  const m=matches.at(-1);
  if(!m||m.index+m[0].length!==after.length||(m.index>0&&after[m.index-1]==='\\'))return false;
  if((m[7]||m[8])&&m.index>0&&(after[m.index-1]===m[0][0]||(m[8]&&/\w/.test(after[m.index-1]))))return false;
  const mark=m[2]||m[3]?'strong':m[4]?'strike':m[5]?'highlight':m[6]?'code':m[7]||m[8]?'em':'link';
  const inner=m[2]||m[3]||m[4]||m[5]||m[6]||m[7]||m[8]||m[9];
  const href=mark==='link'?safeHref(m[10]):null;if(mark==='link'&&!href)return false;
  view.dispatch(state.tr.insertText(text,from,to));
  const start=$from.start()+m.index,tr=closeHistory(view.state.tr);
  const marks=view.state.doc.resolve(start).marks().filter(x=>x.type!==schema.marks[mark]);
  tr.replaceWith(start,from+text.length,schema.text(inner,[...marks,schema.marks[mark].create(mark==='link'?{href}:null)]));
  tr.setSelection(TextSelection.create(tr.doc,start+inner.length));tr.setStoredMarks(marks);
  view.dispatch(tr);return true;
}
export function markdownPlugin(){
  return new Plugin({props:{
    handleTextInput:markdownInput,
    transformPastedHTML:sanitizeHTML,
    handlePaste(view,event){
      const data=event.clipboardData,text=data?.getData('text/plain');
      if(!text||!looksLikeMarkdown(text)||view.state.selection.$from.parent.type===view.state.schema.nodes.code_block)return false;
      const html=data.getData('text/html');
      if(html&&/<(?:strong|b|i|em|a|h[1-6]|ul|ol|li|table|pre|code|blockquote|mark|s|u|sup|sub)\b|font-weight\s*:\s*(?:bold|[6-9]00)|font-style\s*:\s*italic/i.test(html))return false;
      const box=document.createElement('div');box.append(markdownFragment(text));
      const singleParagraph=box.childNodes.length===1&&box.firstChild?.nodeName==='P'&&!/[\r\n]/.test(text);
      const parsed=PMParser.fromSchema(view.state.schema).parse(box,singleParagraph?{preserveWhitespace:true}:{});
      if(!parsed.childCount)return false;
      const inline=parsed.childCount===1&&parsed.firstChild.type===view.state.schema.nodes.paragraph&&!/[\r\n]/.test(text)&&view.state.selection.$from.parent.isTextblock;
      const content=inline?parsed.firstChild.content:parsed.content;
      view.dispatch(closeHistory(view.state.tr).replaceSelection(new Slice(content,0,0)).scrollIntoView());
      return true;
    }
  }});
}

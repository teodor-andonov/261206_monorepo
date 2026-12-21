import {Schema,Fragment,DOMParser as PMParser,DOMSerializer} from 'prosemirror-model';
import {EditorState,Selection,TextSelection} from 'prosemirror-state';
import {EditorView} from 'prosemirror-view';
import {schema as basic} from 'prosemirror-schema-basic';
import {addListNodes,wrapInList,splitListItem,liftListItem,sinkListItem} from 'prosemirror-schema-list';
import {tableNodes,tableEditing,goToNextCell,columnResizing,addRowBefore,addRowAfter,deleteRow,addColumnBefore,addColumnAfter,deleteColumn,mergeCells,splitCell,toggleHeaderRow,deleteTable} from 'prosemirror-tables';
import {history,undo,redo,closeHistory} from 'prosemirror-history';
import {keymap} from 'prosemirror-keymap';
import {baseKeymap,toggleMark,setBlockType,wrapIn,lift,chainCommands} from 'prosemirror-commands';
import {safeHref} from './links.js';
import {markdownPlugin} from './markdown.js';
import {sectionsPlugin} from './sections.js';
import {lineSelectionPlugin,BlockSelection,selectedBlocks,listScope} from './line-commands.js';
import {imageSpec,languageName} from './images.js';
import {richPlugin,installImageView} from './rich.js';
import {findPlugin} from './find.js';
let nodes=addListNodes(basic.spec.nodes.remove('image'),'paragraph block*','block');
nodes=nodes.append({image_block:imageSpec});
const originalCode=nodes.get('code_block');
nodes=nodes.update('code_block',{...originalCode,attrs:{language:{default:''}},parseDOM:[{tag:'pre',preserveWhitespace:'full',getAttrs:dom=>({language:languageName(dom.getAttribute('data-language')||dom.querySelector('code')?.className.replace(/^language-/,''))})}],toDOM:node=>['pre',{'data-language':node.attrs.language},['code',0]]});
nodes=nodes.update('bullet_list',{...nodes.get('bullet_list'),parseDOM:[{tag:'ul:not([data-task-list])'}]});
nodes=nodes.update('list_item',{...nodes.get('list_item'),attrs:{checked:{default:false}},parseDOM:[{tag:'li',getAttrs:dom=>({checked:dom.getAttribute('data-checked')==='true'})}],toDOM:node=>['li',node.attrs.checked?{'data-checked':'true'}:{},0]});
nodes=nodes.append({task_list:{content:'list_item+',group:'block',parseDOM:[{tag:'ul[data-task-list]'}],toDOM:()=>['ul',{'data-task-list':''},0]}}).append(tableNodes({tableGroup:'block',cellContent:'block+'}));
const marks=basic.spec.marks.update('link',{attrs:{href:{}},inclusive:false,parseDOM:[{tag:'a[href]',getAttrs:dom=>{const href=safeHref(dom.getAttribute('href'));return href?{href}:false}}],toDOM:m=>['a',{href:m.attrs.href,rel:'noopener noreferrer'},0]}).append({
  underline:{parseDOM:[{tag:'u'},{style:'text-decoration=underline'}],toDOM:()=>['u',0]},
  strike:{parseDOM:[{tag:'s'},{tag:'strike'},{tag:'del'},{style:'text-decoration=line-through'}],toDOM:()=>['s',0]},
  highlight:{parseDOM:[{tag:'mark'},{style:'background-color=yellow'}],toDOM:()=>['mark',0]},
  superscript:{excludes:'subscript',parseDOM:[{tag:'sup'}],toDOM:()=>['sup',0]},
  subscript:{excludes:'superscript',parseDOM:[{tag:'sub'}],toDOM:()=>['sub',0]}
});
export const schema=new Schema({nodes,marks});
export function parseContent(fragment){
  const box=document.createElement('div');box.append(fragment.cloneNode(true));
  return PMParser.fromSchema(schema).parse(box,{preserveWhitespace:true});
}
export function serializeContent(doc){
  const box=document.createElement('div');
  box.append(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
  return box;
}
function addTable(state,dispatch){
  const {table,table_row,table_cell,table_header,paragraph}=schema.nodes;
  const rows=[table_row.create(null,[table_header.create(null,paragraph.create(null,schema.text('Column 1'))),table_header.create(null,paragraph.create(null,schema.text('Column 2')))]),table_row.create(null,[table_cell.createAndFill(),table_cell.createAndFill()])];
  if(dispatch)dispatch(state.tr.replaceSelectionWith(table.create(null,rows)).scrollIntoView());return true;
}
export function currentBlockType(state){
  const {$from}=state.selection;
  for(let d=$from.depth;d>0;d--){
    const n=$from.node(d),t=n.type.name;
    if(t==='bullet_list')return 'bullet';
    if(t==='ordered_list')return 'number';
    if(t==='task_list')return 'checklist';
  }
  for(let d=$from.depth;d>0;d--)if($from.node(d).type.name==='blockquote')return 'quote';
  const r=state.selection instanceof BlockSelection?selectedBlocks(state)[0]?.node||$from.parent:$from.parent;
  return r.type.name==='heading'?'h'+r.attrs.level:({paragraph:'p',blockquote:'quote',code_block:'codeBlock',horizontal_rule:'divider',table:'table',image_block:'image'})[r.type.name]||'p';
}
function selectedListItems(state){return listScope(state.doc,state.selection.from,state.selection.to)===null?[]:selectedBlocks(state)}
function convertListItems(id){
  return (state,dispatch)=>{
    const rows=selectedListItems(state),first=rows[0],last=rows.at(-1);
    if(!first||first.parentPos===null||first.parentPos===undefined||first.node.type.name!=='list_item')return false;
    const parent=state.doc.nodeAt(first.parentPos),n=schema.nodes;
    const target={bullet:n.bullet_list,number:n.ordered_list,checklist:n.task_list}[id];
    if(target===parent.type)return true;
    const before=[],after=[],items=rows.map(r=>r.node);
    parent.forEach((node,off,i)=>{if(i<first.index)before.push(node);if(i>last.index)after.push(node)});
    const copyList=(content,start)=>parent.type.create(parent.type===n.ordered_list?{...parent.attrs,order:parent.attrs.order+start}:parent.attrs,content);
    const out=before.length?[copyList(before,0)]:[];
    const offset=out.reduce((a,b)=>a+b.nodeSize,0);
    let middle=[];
    if(target){
      const converted=items.map(li=>n.list_item.create({checked:target===n.task_list?li.attrs.checked:false},li.content));
      middle=[target.create(target===n.ordered_list?{order:1}:null,converted)];
    }else if(['p','h1','h2','h3','h4','h5','h6','quote','codeBlock'].includes(id)){
      for(const li of items){
        const p=li.firstChild;
        let block=p;
        if(/^h[1-6]$/.test(id))block=n.heading.create({level:Number(id[1])},p.content);
        else if(id==='quote')block=n.blockquote.create(null,p);
        else if(id==='codeBlock')block=n.code_block.create(null,p.textContent?schema.text(p.textContent):null);
        middle.push(block);
        for(let i=1;i<li.childCount;i++)middle.push(li.child(i));
      }
    }else return false;
    out.push(...middle);
    if(after.length)out.push(copyList(after,last.index+1));
    if(!dispatch)return true;
    const tr=closeHistory(state.tr).replaceWith(first.parentPos,first.parentPos+parent.nodeSize,Fragment.fromArray(out));
    const pos=first.parentPos+offset;
    if(state.selection instanceof BlockSelection){const a=pos+(target?1:0),size=target?middle[0].content.size:middle.reduce((v,x)=>v+x.nodeSize,0);tr.setSelection(BlockSelection.create(tr.doc,a,a+size));}
    else{
      const oldStart=first.from+2,newStart=pos+(target?3:id==='quote'?2:1),delta=Math.max(0,state.selection.from-oldStart);
      const end=newStart+(items[0].firstChild?.content.size||0),caret=Math.min(newStart+delta,end);
      if(rows.length===1&&state.selection instanceof TextSelection){const a=Math.max(newStart,Math.min(end,newStart+state.selection.anchor-oldStart)),b=Math.max(newStart,Math.min(end,newStart+state.selection.head-oldStart));tr.setSelection(TextSelection.create(tr.doc,a,b))}
      else tr.setSelection(Selection.near(tr.doc.resolve(Math.min(caret,tr.doc.content.size)),1));
    }
    dispatch(tr);return true;
  };
}

function listCommand(type){
  return (state,dispatch,view)=>{
    const id=type===schema.nodes.bullet_list?'bullet':type===schema.nodes.ordered_list?'number':'checklist';
    if(convertListItems(id)(state,dispatch))return true;
    const {$from}=state.selection;
    for(let d=$from.depth;d>0;d--){
      const node=$from.node(d);
      if([schema.nodes.bullet_list,schema.nodes.ordered_list,schema.nodes.task_list].includes(node.type)){
        if(node.type===type)return liftListItem(schema.nodes.list_item)(state,dispatch,view);
        if(dispatch){
          const tr=state.tr.setNodeMarkup($from.before(d),type);
          if(type!==schema.nodes.task_list)node.forEach((li,offset)=>{if(li.attrs.checked)tr.setNodeMarkup($from.before(d)+1+offset,null,{checked:false})});
          dispatch(tr);
        }
        return true;
      }
    }
    const wrap=wrapInList(type);
    if(wrap(state,dispatch,view))return true;
    if(!setBlockType(schema.nodes.paragraph)(state))return false;
    if(!dispatch)return true;
    let intermediate;setBlockType(schema.nodes.paragraph)(state,tr=>{intermediate=tr},view);
    const next=state.apply(intermediate);let transformed;
    if(!wrap(next,tr=>{transformed=tr},view))return false;
    for(const step of transformed.steps)intermediate.step(step);
    intermediate.setSelection(transformed.selection.getBookmark().resolve(intermediate.doc));dispatch(intermediate);return true;
  };
}
function divider(state,dispatch){
  if(dispatch){
    const tr=state.tr.replaceSelectionWith(schema.nodes.horizontal_rule.create());
    const pos=tr.selection.to;
    if(pos===tr.doc.content.size)tr.insert(pos,schema.nodes.paragraph.create());
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(pos,tr.doc.content.size)),1));
    dispatch(tr);
  }return true;
}
export const formatting={
  bold:toggleMark(schema.marks.strong),italic:toggleMark(schema.marks.em),
  underline:toggleMark(schema.marks.underline),strikeThrough:toggleMark(schema.marks.strike),
  highlight:toggleMark(schema.marks.highlight),inlineCode:toggleMark(schema.marks.code),
  superscript:toggleMark(schema.marks.superscript),subscript:toggleMark(schema.marks.subscript),
  p:chainCommands(convertListItems('p'),setBlockType(schema.nodes.paragraph),liftListItem(schema.nodes.list_item),lift),
  ...Object.fromEntries([1,2,3,4,5,6].map(level=>['h'+level,chainCommands(convertListItems('h'+level),setBlockType(schema.nodes.heading,{level}))])),
  quote:chainCommands(convertListItems('quote'),wrapIn(schema.nodes.blockquote),lift),
  bullet:listCommand(schema.nodes.bullet_list),number:listCommand(schema.nodes.ordered_list),checklist:listCommand(schema.nodes.task_list),
  divider,codeBlock:chainCommands(convertListItems('codeBlock'),setBlockType(schema.nodes.code_block)),table:addTable,undo,redo,
  addRowBefore,addRowAfter,deleteRow,addColumnBefore,addColumnAfter,deleteColumn,mergeCells,splitCell,toggleHeaderRow,deleteTable,
  indent:sinkListItem(schema.nodes.list_item),outdent:chainCommands(liftListItem(schema.nodes.list_item),lift)
};
export function stateFor(doc,commands){
  return EditorState.create({schema,doc,plugins:[
    history(),richPlugin(),markdownPlugin(),sectionsPlugin(),lineSelectionPlugin(),findPlugin(),keymap({
      'Enter':splitListItem(schema.nodes.list_item,{checked:false}),
      'Tab':chainCommands(goToNextCell(1),sinkListItem(schema.nodes.list_item)),
      'Shift-Tab':chainCommands(goToNextCell(-1),liftListItem(schema.nodes.list_item))
    }),keymap(baseKeymap),columnResizing({cellMinWidth:40}),tableEditing()
  ]});
}
export function mountEditor(element,doc,commands,onChange,options={}){
  const view=new EditorView(element,{
    state:stateFor(doc,commands),
    attributes:{class:'editor',role:'textbox','aria-multiline':'true','aria-label':'Document content',spellcheck:'true'},
    nodeViews:{image_block:installImageView},
    handleTextInput:options.handleTextInput,
    handleKeyDown:options.handleKeyDown,
    handleScrollToSelection:options.handleScrollToSelection,
    dispatchTransaction(tr){
      const next=view.state.apply(tr);view.updateState(next);onChange(tr.docChanged);
    }
  });
  view.richError=options.onError||(()=>{});
  return view;
}

// Convert the rectangular ProseMirror cell grid to native Word gridSpan/vMerge.
export function tableToWord(table,{blocks,attr,esc}){
  const rows=[...table.rows],active=[],grid=[],layout=[];
  for(const row of rows){
    const line=[],occupied=new Set();let col=0;
    for(const item of active.filter(x=>x.left>0)){
      line.push({...item,continuation:true});
      for(let k=0;k<item.span;k++)occupied.add(item.col+k);
      item.left--;
    }
    for(const cell of row.cells){
      while(occupied.has(col))col++;
      const span=Math.max(1,cell.colSpan),down=Math.max(1,cell.rowSpan);
      const widths=(cell.getAttribute('data-colwidth')||'').split(',').map(Number);
      const explicit=widths.length===span&&widths.some(x=>x>0);
      const item={col,span,down,cell,explicit,widths,left:down-1};
      for(let k=0;k<span;k++){if(occupied.has(col+k))throw Error('Overlapping table cells');occupied.add(col+k);if(explicit&&widths[k]>0)grid[col+k]=widths[k]}
      line.push(item);if(down>1)active.push(item);col+=span;
    }
    layout.push(line.sort((a,b)=>a.col-b.col));
    const count=Math.max(0,...occupied)+1;while(grid.length<count)grid.push(0);
  }
  if(active.some(x=>x.left>0))throw Error('Invalid table rowspan');
  const twips=px=>Math.round(px*15);
  const headerCell=cell=>cell.tagName==='TH';
  let xml='<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="B0B0B0"/>').join('')+'</w:tblBorders></w:tblPr><w:tblGrid>'+Array.from(grid,x=>'<w:gridCol w:w="'+(x?twips(x):0)+'"/>').join('')+'</w:tblGrid>';
  for(const line of layout){
    const fullHeader=line.length&&line.every(x=>headerCell(x.cell));
    xml+='<w:tr>'+(fullHeader?'<w:trPr><w:tblHeader/></w:trPr>':'');
    for(const item of line){
      const {cell,span,down,continuation,explicit,widths}=item;
      const width=explicit?widths.reduce((s,n,i)=>s+twips(n||grid[item.col+i]||96),0):0;
      // The header shading also distinguishes mixed header cells in a regular row.
      const pr='<w:tcW w:w="'+width+'" w:type="'+(explicit?'dxa':'auto')+'"/>'+(span>1?'<w:gridSpan w:val="'+span+'"/>':'')+(continuation?'<w:vMerge/>':down>1?'<w:vMerge w:val="restart"/>':'')+(headerCell(cell)?'<w:shd w:val="clear" w:color="auto" w:fill="E9E9E9"/>':'');
      xml+='<w:tc><w:tcPr>'+pr+'</w:tcPr>'+(continuation?'<w:p/>':blocks(cell)||'<w:p/>')+'</w:tc>';
    }
    xml+='</w:tr>';
  }
  return xml+'</w:tbl>';
}
export function wordToTable(node,{child,attr,fill}){
  const table=document.createElement('table'),tb=document.createElement('tbody'),grid=[...(child(node,'tblGrid')?.children||[])].filter(x=>x.localName==='gridCol').map(x=>Math.max(0,Math.round(Number(attr(x,'w'))/15)||0));
  let active=new Map();
  for(const row of [...node.children].filter(c=>c.localName==='tr')){
    const tr=document.createElement('tr'),next=new Map();let col=Math.max(0,Number(attr(child(child(row,'trPr'),'gridBefore')))||0);
    const header=child(child(row,'trPr'),'tblHeader');
    for(const cell of [...row.children].filter(c=>c.localName==='tc')){
      const pr=child(cell,'tcPr'),span=Math.max(1,Math.min(100,Number(attr(child(pr,'gridSpan')))||1)),vm=child(pr,'vMerge');
      if(vm&&attr(vm)!=='restart'&&active.has(col)){
        const old=active.get(col);old.rowSpan++;next.set(col,old);col+=span;continue;
      }
      const shade=attr(child(pr,'shd'),'fill');
      const td=document.createElement(header&&!['0','false','off'].includes(attr(header))||shade==='E9E9E9'?'th':'td');
      if(span>1)td.colSpan=span;
      if(attr(child(pr,'tcW'),'type')==='dxa'&&grid.length>=col+span){
        const widths=grid.slice(col,col+span);if(widths.some(x=>x>0))td.setAttribute('data-colwidth',widths.join(','));
      }
      fill(cell,td);if(!td.childNodes.length)td.append(document.createElement('p'));
      tr.append(td);
      if(vm&&attr(vm)==='restart')next.set(col,td);
      col+=span;
    }
    active=next;tb.append(tr);
  }
  table.append(tb);return table;
}

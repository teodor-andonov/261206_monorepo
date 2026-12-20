// Deliberately small Markdown subset. DOM construction only; raw HTML is literal text.
// No HTML parser or remote images. Links are explicit navigation, never auto-loaded.
function safeLink(value) {
  const s = value.trim();
  return /^(?:https?:\/\/|mailto:)[^\s<>"\u0000-\u001f\u007f]+$/i.test(s) ? s : null;
}
function appendInline(doc, parent, source, depth = 0) {
  if (depth > 12) { parent.append(doc.createTextNode(source)); return; }
  const pattern = /(\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|\[[^\]\n]+\]\([^\s)\n]+\))/g;
  let offset = 0;
  for (const match of source.matchAll(pattern)) {
    parent.append(doc.createTextNode(source.slice(offset,match.index)));
    const token=match[0]; let node, inside;
    if (token[0]==="\x60") {
      node=doc.createElement("code");node.textContent=token.slice(1,-1);
    } else if (token[0]==="[") {
      const m=/^\[([^\]]+)\]\(([^)]+)\)$/.exec(token), href=safeLink(m[2]);
      if (!href) parent.append(doc.createTextNode(token));
      else {node=doc.createElement("a");node.setAttribute("href",href);node.setAttribute("rel","noopener noreferrer");node.textContent=m[1];}
    } else {
      const n=token.startsWith("**")||token.startsWith("__")?2:1;
      node=doc.createElement(n===2?"strong":"em");
      inside=token.slice(n,-n);appendInline(doc,node,inside,depth+1);
    }
    if(node)parent.append(node);
    offset=match.index+token.length;
  }
  parent.append(doc.createTextNode(source.slice(offset)));
}

function renderMarkdown(doc, source) {
  const fragment=doc.createDocumentFragment();
  const lines=source.replace(/\r\n?/g,"\n").split("\n");
  const heading=/^(#{1,6})[ \t]+(.+)$/;
  const list=/^\s*([-+*]|\d+\.)[ \t]+(.+)$/;
  const isStart=s=>heading.test(s)||list.test(s)||/^\s{0,3}(?:\x60{3}|>)/.test(s);
  for(let i=0;i<lines.length;) {
    const line=lines[i];
    if(!line.trim()){i++;continue;}
    let m;
    if((m=heading.exec(line))){
      const h=doc.createElement("h"+m[1].length);appendInline(doc,h,m[2]);fragment.append(h);i++;continue;
    }
    if(/^\s{0,3}\x60{3}/.test(line)){
      const pre=doc.createElement("pre"),code=doc.createElement("code"),body=[];i++;
      while(i<lines.length&&!/^\s{0,3}\x60{3}/.test(lines[i]))body.push(lines[i++]);
      if(i<lines.length)i++;code.textContent=body.join("\n");pre.append(code);fragment.append(pre);continue;
    }
    if((m=list.exec(line))){
      const ordered=/^\d/.test(m[1]),ul=doc.createElement(ordered?"ol":"ul");
      if(ordered)ul.setAttribute("start",String(parseInt(m[1],10)));
      while(i<lines.length&&(m=list.exec(lines[i]))&&/^\d/.test(m[1])===ordered){
        const li=doc.createElement("li");appendInline(doc,li,m[2]);ul.append(li);i++;
      }
      fragment.append(ul);continue;
    }
    if(/^\s{0,3}>/.test(line)){
      const q=doc.createElement("blockquote"),body=[];
      while(i<lines.length&&/^\s{0,3}>/.test(lines[i]))body.push(lines[i++].replace(/^\s{0,3}> ?/,""));
      appendInline(doc,q,body.join(" "));fragment.append(q);continue;
    }
    const p=doc.createElement("p"),body=[line];i++;
    while(i<lines.length&&lines[i].trim()&&!isStart(lines[i]))body.push(lines[i++]);
    appendInline(doc,p,body.join(" "));fragment.append(p);
  }
  return fragment;
}

export { safeLink, appendInline, renderMarkdown };

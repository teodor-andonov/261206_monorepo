import { safeColor } from '../render/style.js';

const NS="http://www.w3.org/2000/svg";
const TAGS=new Set(["svg","g","path","rect","circle","ellipse","line","polyline","polygon","text","tspan","title","desc"]);
const NUMERIC=new Set(["x","y","x1","x2","y1","y2","cx","cy","r","rx","ry","width","height","stroke-width","opacity","fill-opacity","stroke-opacity","font-size","stroke-dashoffset","stroke-miterlimit","dx","dy"]);
const PAINT=new Set(["fill","stroke","color"]);
const ENUM={
  "stroke-linecap":["butt","round","square"],
  "stroke-linejoin":["miter","round","bevel"],
  "fill-rule":["nonzero","evenodd"],
  "text-anchor":["start","middle","end"],
  "dominant-baseline":["auto","middle","central","hanging","alphabetic"],
  "font-weight":["normal","bold","100","200","300","400","500","600","700","800","900"],
  "vector-effect":["none","non-scaling-stroke"],
  "display":["inline","none"],
  "visibility":["visible","hidden"]
};
const num="[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?";
const single=new RegExp("^"+num+"(?:px|%)?$");
const numbers=new RegExp("^"+num+"(?:[ ,\\t\\r\\n]+"+num+")*$");
function safeSvgAttribute(name,value) {
  const s=value.trim();
  if(PAINT.has(name))return safeColor(s,null);
  if(NUMERIC.has(name))return single.test(s)?s:null;
  if(Object.hasOwn(ENUM,name))return ENUM[name].includes(s)?s:null;
  if(name==="viewBox"){
    if(!numbers.test(s))return null;
    const values=s.split(/[ ,\t\r\n]+/).map(Number);
    return values.length===4&&values.every(Number.isFinite)&&values[2]>0&&values[3]>0?s:null;
  }
  if(name==="d")return /^[MmZzLlHhVvCcSsQqTtAa0-9eE.,+\-\s]+$/.test(s)?s:null;
  if(name==="points"||name==="stroke-dasharray")return numbers.test(s)||s==="none"?s:null;
  if(name==="transform")return /^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\([0-9eE.,+\-\s]+\)\s*)+$/.test(s)?s:null;
  if(name==="preserveAspectRatio")return /^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max)(?:\s+(?:meet|slice))?)$/.test(s)?s:null;
  if(name==="font-family")return /^[A-Za-z0-9 ,_-]{1,100}$/.test(s)?s:null;
  return null;
}
function sanitizeSvg(doc,source,fit="contain") {
  // Reject DTD/entities before parsing. No parsed element is ever inserted directly.
  if(typeof source!=="string"||source.length>2_000_000||/<!\s*(?:DOCTYPE|ENTITY)/i.test(source))throw Error("Unsupported SVG source");
  const Parser=doc.defaultView?.DOMParser || globalThis.DOMParser;
  if(!Parser)throw Error("SVG parser unavailable");
  const parsed=new Parser().parseFromString(source,"image/svg+xml"),root=parsed.documentElement;
  if(!root||root.localName!=="svg"||root.namespaceURI!==NS||parsed.getElementsByTagName("parsererror").length)throw Error("Invalid SVG XML");
  let count=0,removed=0;
  function build(input,depth=0){
    if(depth>64||++count>20000)throw Error("SVG complexity limit exceeded");
    if(input.namespaceURI!==NS||!TAGS.has(input.localName)){removed++;return null;}
    const node=doc.createElementNS(NS,input.localName);
    for(const attr of input.attributes){
      if(attr.namespaceURI||attr.name==="xmlns"){if(attr.name!=="xmlns")removed++;continue;}
      const value=safeSvgAttribute(attr.name,attr.value);
      if(value!==null)node.setAttribute(attr.name,value);else removed++;
    }
    for(const child of input.childNodes){
      if(child.nodeType===1){const item=build(child,depth+1);if(item)node.append(item);}
      else if((child.nodeType===3||child.nodeType===4)&&["text","tspan","title","desc"].includes(input.localName))node.append(doc.createTextNode(child.nodeValue));
    }
    return node;
  }
  const node=build(root);
  // Keep the authored viewBox or derive it from finite numeric dimensions.
  if(!node.hasAttribute("viewBox")){
    const width=parseFloat(node.getAttribute("width")),height=parseFloat(node.getAttribute("height"));
    node.setAttribute("viewBox","0 0 "+(width>0&&Number.isFinite(width)?width:300)+" "+(height>0&&Number.isFinite(height)?height:150));
  }
  node.setAttribute("width","100%");
  node.setAttribute("height","100%");
  node.setAttribute("preserveAspectRatio",fit==="fill"?"none":fit==="cover"?"xMidYMid slice":"xMidYMid meet");
  return {node,removed};
}

export { NS, safeSvgAttribute, sanitizeSvg };

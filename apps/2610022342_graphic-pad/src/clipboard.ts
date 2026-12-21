import { parseSvg, cloneWithNewIds, NS } from './document';
export function selectionSnapshot(root:Element,nodes:Element[]):string {
  const snapshot=root.ownerDocument.createElementNS(NS,'svg');
  for(const defs of [...root.children].filter(n=>n.localName==='defs'))snapshot.append(defs.cloneNode(true));
  for(const node of nodes)snapshot.append(node.cloneNode(true));
  return new XMLSerializer().serializeToString(snapshot);
}
export function pasteSnapshot(root:Element,parent:Element,source:string):Element[] {
  const parsed=parseSvg(source);
  // Remap once for the whole selection so sibling references stay connected.
  const copy=cloneWithNewIds(parsed.documentElement,root),nodes:Element[]=[];
  for(const child of [...copy.children]){const node=root.ownerDocument.importNode(child,true);if(node.localName==='defs')root.prepend(node);else{parent.append(node);nodes.push(node);}}
  return nodes;
}

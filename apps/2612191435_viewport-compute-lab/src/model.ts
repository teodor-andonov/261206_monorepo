import ts from 'typescript';
import {reviewOps} from './study-review.ts';
import {assemblyOps} from './study-assembly.ts';
import {studyOps} from './study.ts';
import {type V,type Value,type Kind,type Point,type Vector,type Plane,type Surface,type Grid,type Field,
  plus,scale,unit,length,line,intersect,kind,subdivide,evaluatePanels} from './geometry.ts';

export type Input = {label:string, kinds:Kind[], fallback?:number|string, pick?:boolean};
export type HandleRule = {label:string, mode:'point'|'vector'|'length', index:number};
export type Operation = {label:string, result:Kind, inputs:Input[], extra?:Input, evaluate:(args:Value[],refs:(string|undefined)[])=>Value, handles?:HandleRule[], group:'Geometry'|'Façade'};
const val=(label:string,fallback:number|string):Input=>({label,kinds:[typeof fallback==='number'?'number':'string'],fallback});
const ref=(label:string,...kinds:Kind[]):Input=>({label,kinds,pick:true});
const coord=['X','Y','Z'];
const positive=(n:Value,label:string)=>{if(typeof n!=='number'||n<=0)throw Error(label+' must be positive.'); return n;};
function plane([p,d,w,h]:Value[]):Plane {
  const key=String(d).toUpperCase(), dims:Record<string,[number,number,number]>={XY:[2,0,1],XZ:[1,0,2],YZ:[0,1,2]};
  if(!Object.hasOwn(dims,key))throw Error('Plane orientation must be XY, XZ or YZ.');
  const [normal,u,v]=dims[key];
  return {kind:'plane',p:(p as Point).p,normal,u,v,width:positive(w,'Width'),height:positive(h,'Height')};
}
function nonnegative(n:Value,label:string){if(typeof n!=='number'||n<0)throw Error(label+' must be zero or greater.');return n;}
export const ops:Record<string,Operation>={
  ...studyOps,
  ...assemblyOps,
  ...reviewOps,
  point:{label:'Point',result:'point',group:'Geometry',inputs:coord.map(k=>val(k,0)),evaluate:a=>({kind:'point',p:a as V})},
  vector:{label:'Vector',result:'vector',group:'Geometry',inputs:coord.map((k,i)=>val(k,i===0?1:0)),evaluate:a=>{
    if(length(a as V)<1e-8)throw Error('Direction cannot be zero.');return {kind:'vector',p:a as V};
  }},
  line:{label:'Line through points',result:'line',group:'Geometry',inputs:[ref('Start','point'),ref('End','point')],
    evaluate:([a,b])=>line((a as Point).p,(b as Point).p),handles:[{label:'Move start',mode:'point',index:0},{label:'Move end',mode:'point',index:1}]},
  vectorLine:{label:'Line from vector',result:'line',group:'Geometry',inputs:[ref('Origin','point'),ref('Direction','vector'),val('Length',2)],
    evaluate:([a,v,n])=>{const p=(a as Point).p;return line(p,plus(p,scale(unit((v as Vector).p),positive(n,'Length'))));},
    handles:[{label:'Move origin',mode:'point',index:0},{label:'Rotate direction',mode:'vector',index:1},{label:'Stretch length',mode:'length',index:2}]},
  plane:{label:'Bounded plane',result:'plane',group:'Geometry',
    inputs:[ref('Origin','point'),val('Orientation','XY'),val('Width',4),val('Height',3)],evaluate:plane,
    handles:[{label:'Move plane origin',mode:'point',index:0}]},
  intersection:{label:'Intersect bounded planes',result:'line',group:'Geometry',inputs:[ref('First plane','plane'),ref('Second plane','plane')],
    evaluate:([a,b])=>intersect(a as Plane,b as Plane)},
  facade:{label:'Curved façade surface',result:'surface',group:'Façade',inputs:[val('Width',8),val('Height',3.6),val('Bow',1.1)],
    evaluate:([w,h,b])=>({kind:'surface',width:positive(w,'Width'),height:positive(h,'Height'),bow:b as number})},
  subdivide:{label:'Subdivide surface',result:'grid',group:'Façade',inputs:[ref('Surface','surface'),val('Columns',6),val('Rows',3)],
    evaluate:([s,c,r])=>subdivide(s as Surface,c as number,r as number)},
  distanceField:{label:'Distance field',result:'field',group:'Façade',
    inputs:[ref('Attractor','point'),val('Radius',5),val('Near depth',0.08),val('Far depth',0.55)],
    evaluate:([p,r,n,f])=>({kind:'field',mode:'distance',point:(p as Point).p,radius:positive(r,'Radius'),
      near:nonnegative(n,'Near depth'),far:nonnegative(f,'Far depth')})},
  gradientField:{label:'Local U gradient',result:'field',group:'Façade',inputs:[val('Start depth',0.08),val('End depth',0.55)],
    evaluate:([n,f])=>({kind:'field',mode:'gradient',near:nonnegative(n,'Start depth'),far:nonnegative(f,'End depth')})},
  panelize:{label:'Panels from cells',result:'panels',group:'Façade',
    inputs:[ref('Grid','grid'),{label:'Depth',kinds:['number','field'],fallback:0.12,pick:true}],
    evaluate:([g,f])=>evaluatePanels(g as Grid,typeof f==='number'?nonnegative(f,'Depth'):f as Field)},
};
export const portFor=(o:Operation,i:number)=>o.inputs[i]??o.extra;
export type Span={from:number,to:number};
export type Arg = Span & {text:string, target?:string};
export type Entry=Span & {name:string,op?:string,args:Arg[],value:Value,def?:Operation};
export type Model={source:string,entries:Map<string,Entry>};
type Definition=Span & {name:string, node:ts.Expression};
function failAt(file:ts.SourceFile,node:ts.Node,msg:string):never {
  const {line,character}=file.getLineAndCharacterOfPosition(node.getStart(file));
  throw Error((line+1)+':'+(character+1)+' '+msg);
}
export function parse(source:string):Model {
  if(source.length>100000)throw Error('The model exceeds the 100 KB prototype limit.');
  const file=ts.createSourceFile('model.ts',source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.TS);
  const syntax=(file as ts.SourceFile & {parseDiagnostics: readonly ts.Diagnostic[]}).parseDiagnostics[0];
  if(syntax){
    const {line,character}=file.getLineAndCharacterOfPosition(syntax.start??0);
    throw Error((line+1)+':'+(character+1)+' '+ts.flattenDiagnosticMessageText(syntax.messageText,' '));
  }
  const decls=new Map<string,Definition>(), entries=new Map<string,Entry>(),active=new Set<string>();
  for(const st of file.statements){
    if(ts.isEmptyStatement(st))continue;
    if(!ts.isVariableStatement(st)||st.modifiers?.length||!(st.declarationList.flags&ts.NodeFlags.Const)||st.declarationList.declarations.length!==1)
      failAt(file,st,'Use one const declaration per statement.');
    const d=st.declarationList.declarations[0];
    if(!ts.isIdentifier(d.name)||!d.initializer||d.type||d.exclamationToken)failAt(file,d,'Use const name = expression.');
    const name=d.name.text;
    if(decls.has(name))failAt(file,d,'Duplicate name '+name+'.');
    decls.set(name,{name,node:d.initializer,from:st.getStart(file),to:st.getEnd()});
  }
  function literalOrRef(n:ts.Expression):Value {
    if(ts.isNumericLiteral(n)||(ts.isPrefixUnaryExpression(n)&&n.operator===ts.SyntaxKind.MinusToken&&ts.isNumericLiteral(n.operand))){
      const value=Number(n.getText(file).replaceAll('_','').replace(/^-\s+/,'-'));
      if(!Number.isFinite(value)||Math.abs(value)>1e6)failAt(file,n,'Use a finite number between −1,000,000 and 1,000,000.');
      return value;
    }
    if(ts.isStringLiteral(n))return n.text;
    if(ts.isIdentifier(n))return resolve(n.text,n).value;
    return failAt(file,n,'Use a literal or a reference to a named value here.');
  }
  function resolve(name:string,at:ts.Node):Entry{
    const done=entries.get(name);if(done)return done;
    if(active.has(name))return failAt(file,at,'Circular dependency at '+name+'.');
    const d=decls.get(name);if(!d)return failAt(file,at,'Unknown input '+name+'.');
    active.add(name);
    const n=d.node;
    const span=(expr:ts.Expression):Arg=>({from:expr.getStart(file),to:expr.getEnd(),text:expr.getText(file),target:ts.isIdentifier(expr)?expr.text:undefined});
    let entry:Entry;
    if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&!n.typeArguments&&!n.questionDotToken&&Object.hasOwn(ops,n.expression.text)){
      const op=n.expression.text,def=ops[op];
      if(def.extra?n.arguments.length<def.inputs.length:n.arguments.length!==def.inputs.length)failAt(file,n,def.label+' needs '+def.inputs.length+' inputs.');
      const args=n.arguments.map(span);
      const values=n.arguments.map((arg,i)=>{
        const v=literalOrRef(arg);
        const port=portFor(def,i)!;
        if(!port.kinds.includes(kind(v)))failAt(file,arg,port.label+' needs '+port.kinds.join(' or ')+'.');
        return v;
      });
      try{entry={name,from:d.from,to:d.to,op,def,args,value:def.evaluate([...values],args.map(a=>a.target))};}
      catch(e){return failAt(file,n,e instanceof Error?e.message:String(e));}
    }else{
      entry={name,from:d.from,to:d.to,args:[span(n)],value:literalOrRef(n)};
    }
    entries.set(name,entry);active.delete(name);return entry;
  }
  for(const [name,d] of decls)resolve(name,d.node);
  return {source,entries:new Map([...decls.keys()].map(k=>[k,entries.get(k)!]))};
}
export type Edit=Span & {insert:string};
export function spliceSource(source:string,edits:Edit[]):string{
  return [...edits].sort((a,b)=>b.from-a.from).reduce((s,e)=>s.slice(0,e.from)+e.insert+s.slice(e.to),source);
}
export const replace=(arg:Arg,insert:string):Edit=>({from:arg.from,to:arg.to,insert});
export function addDeclaration(model:Model,op:string,args:string[],before?:Entry):{name:string,edit:Edit}{
  let i=1,name=op+i;while(model.entries.has(name))name=op+(++i);
  const at=before?.from??model.source.length,sep=model.source[at-1]==='\n'||at===0?'':'\n';
  return {name,edit:{from:at,to:at,insert:sep+'const '+name+' = '+op+'('+args.join(', ')+');\n'}};
}
export function numericSlot(model:Model,arg:Arg):Arg|undefined {
  if(arg.target){const source=model.entries.get(arg.target);return source&&!source.def&&typeof source.value==='number'?numericSlot(model,source.args[0]):undefined;}
  return arg;
}
export function operationOwner(model:Model,name:string):Entry|undefined{
  const entry=model.entries.get(name);
  return entry&&!entry.def&&entry.args[0].target?operationOwner(model,entry.args[0].target):entry;
}
export const numberText=(n:number)=>String(Number(n.toFixed(4)));
export function coordinateEdits(model:Model,owner:Entry,next:V):Edit[]{
  const slots=owner.args.map(a=>numericSlot(model,a));
  if(slots.length!==3||slots.some(x=>!x))return [];
  const known=new Map<number,Edit>();
  slots.forEach((s,i)=>{const edit=replace(s!,numberText(next[i]));known.set(edit.from,edit);});
  return known.size===3?[...known.values()]:[];
}
export type Gizmo = {label:string,mode:HandleRule['mode'],position:V,direction?:V,edits:(p:V,d:V)=>Edit[]};
export function handlesFor(model:Model,e:Entry):Gizmo[]{
  if(e.op==='point'){
    const edits=(p:V)=>coordinateEdits(model,e,p);
    return edits((e.value as Point).p).length?[{label:'Move point',mode:'point',position:(e.value as Point).p,edits}]:[];
  }
  return (e.def?.handles??[]).flatMap((rule):Gizmo[]=>{
    const arg=e.args[rule.index], owner=arg.target?operationOwner(model,arg.target):undefined;
    if(rule.mode==='point'&&owner?.op==='point'){
      const position=(owner.value as Point).p;
      const edits=(p:V)=>coordinateEdits(model,owner,p);
      return edits(position).length?[{...rule,position,edits}]:[];
    }
    if(e.value&&typeof e.value==='object'&&e.value.kind==='line'){
      const line=e.value,direction=unit([line.b[0]-line.a[0],line.b[1]-line.a[1],line.b[2]-line.a[2]]);
      if(rule.mode==='vector'&&owner?.op==='vector'){
        const magnitude=length((owner.value as Vector).p);
        const edits=(_:V,d:V)=>coordinateEdits(model,owner,scale(d,magnitude));
        return edits(line.a,direction).length?[{...rule,position:line.a,direction,edits}]:[];
      }
      if(rule.mode==='length'){
        const slot=numericSlot(model,arg);
        if(slot)return [{...rule,position:line.b,direction,edits:(p)=>[replace(slot,numberText(Math.max(0.05,
          direction.reduce((s,x,i)=>s+x*(p[i]-line.a[i]),0))))]}];
      }
    }
    return [];
  });
}

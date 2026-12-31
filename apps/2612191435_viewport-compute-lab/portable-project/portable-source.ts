import ts from 'typescript';
type Span={from:number;to:number;text:string};
export type Argument=Span & {ref?:string;refs?:string[];literal?:unknown;call?:{command:string;args:Argument[]};editable:boolean};
export type Definition=Span & {name:string;command?:string;callee?:string;args:Argument[];value:Argument};
function readLiteral(e:ts.Expression):{ok:true;value:unknown}|{ok:false}{
 if(ts.isNumericLiteral(e))return {ok:true,value:Number(e.text)};
 if(ts.isStringLiteral(e))return {ok:true,value:e.text};
 if(ts.isPrefixUnaryExpression(e)&&e.operator===ts.SyntaxKind.MinusToken&&ts.isNumericLiteral(e.operand))return {ok:true,value:-Number(e.operand.text)};
 if(e.kind===ts.SyntaxKind.TrueKeyword||e.kind===ts.SyntaxKind.FalseKeyword)return {ok:true,value:e.kind===ts.SyntaxKind.TrueKeyword};
 if(e.kind===ts.SyntaxKind.NullKeyword)return {ok:true,value:null};
 if(ts.isArrayLiteralExpression(e)){const a=e.elements.map(x=>readLiteral(x));return a.every(x=>x.ok)?{ok:true,value:a.map(x=>x.ok?x.value:null)}:{ok:false}}
 if(ts.isObjectLiteralExpression(e)){const o=Object.create(null);for(const p of e.properties){if(!ts.isPropertyAssignment(p)||!p.name||!(ts.isIdentifier(p.name)||ts.isStringLiteral(p.name)||ts.isNumericLiteral(p.name)))return {ok:false};const v=readLiteral(p.initializer);if(!v.ok||Object.hasOwn(o,p.name.text))return {ok:false};o[p.name.text]=v.value}return {ok:true,value:o}}
 return {ok:false};
}
// Canonicalize the statically addressable subset; never evaluate a reference expression.
export function referenceExpression(e:ts.Expression):string|undefined{
 if(ts.isNonNullExpression(e)||ts.isParenthesizedExpression(e))return referenceExpression(e.expression);
 if(ts.isIdentifier(e))return e.text;
 if(ts.isPropertyAccessExpression(e)){const root=referenceExpression(e.expression);return root===undefined?undefined:root+'.'+e.name.text}
 if(ts.isElementAccessExpression(e)){const root=referenceExpression(e.expression),key=e.argumentExpression;if(root===undefined)return; if(ts.isNumericLiteral(key))return root+'['+key.text+']';if(ts.isStringLiteral(key))return root+'['+JSON.stringify(key.text)+']';}
 if(ts.isCallExpression(e)&&ts.isIdentifier(e.expression)&&e.expression.text==='memberAt'&&e.arguments.length===2){const root=referenceExpression(e.arguments[0]),path=readLiteral(e.arguments[1]);if(root&&path.ok&&Array.isArray(path.value)&&path.value.every(x=>typeof x==='string'))return 'memberAt('+root+', '+JSON.stringify(path.value)+')!'}
}
export function canonicalReference(text:string):string|undefined {
 const f=ts.createSourceFile('reference.ts','const v = '+text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 const st=f.statements[0];if(!st||!ts.isVariableStatement(st))return;
 const e=st.declarationList.declarations[0]?.initializer;return e?referenceExpression(e):undefined;
}
const definitionCache=new Map<string,Map<string,Definition>>();
export function definitions(source:string):Map<string,Definition>{
 const cached=definitionCache.get(source);if(cached){definitionCache.delete(source);definitionCache.set(source,cached);return cached}
 const result=parseDefinitions(source);definitionCache.set(source,result);if(definitionCache.size>3)definitionCache.delete(definitionCache.keys().next().value!);return result
}
function parseDefinitions(source:string):Map<string,Definition>{
 const f=ts.createSourceFile('project.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS),out=new Map<string,Definition>();
 const span=(node:ts.Node)=>({from:node.getStart(f),to:node.getEnd(),text:node.getText(f)});
 const arg=(e:ts.Expression):Argument=>{const l=readLiteral(e),ref=referenceExpression(e);const arr=ts.isArrayLiteralExpression(e)?e.elements.map(referenceExpression):undefined,refs=arr?.every(x=>x!==undefined)?arr as string[]:undefined;const call=ts.isCallExpression(e)&&ts.isIdentifier(e.expression)?{command:e.expression.text,args:e.arguments.map(arg)}:undefined;return {...span(e),refs,ref,literal:l.ok?l.value:undefined,call,editable:l.ok||!!ref||!!refs}};
 for(const st of f.statements){if(!ts.isVariableStatement(st)||!st.modifiers?.some(x=>x.kind===ts.SyntaxKind.ExportKeyword))continue;for(const d of st.declarationList.declarations){if(!ts.isIdentifier(d.name)||!d.initializer)continue;const e=d.initializer,call=ts.isCallExpression(e)?e:undefined;out.set(d.name.text,{...span(st),name:d.name.text,command:call&&ts.isIdentifier(call.expression)?call.expression.text:undefined,callee:call?.expression.getText(f),args:call?.arguments.map(arg)??[],value:arg(e)})}}
 return out
}
export function replaceSpan(source:string,span:Span,value:string){if(source.slice(span.from,span.to)!==span.text)throw Error('Source changed; run it before editing');return source.slice(0,span.from)+value+source.slice(span.to)}
export function argumentAt(def:Definition|undefined,path:readonly number[]):Argument|undefined{let args=def?.args,arg:Argument|undefined;for(const index of path){arg=args?.[index];args=arg?.call?.args}return arg}
export function editArgumentPath(source:string,name:string,path:readonly number[],text:string){const a=argumentAt(definitions(source).get(name),path);if(!a?.editable)throw Error('This expression is not directly editable. Edit source or follow inputs.');return ensureMemberImport(replaceSpan(source,a,text),text)}
export function editArgument(source:string,name:string,index:number,text:string){return editArgumentPath(source,name,[index],text)}
export function overrideMember(source:string,name:string,index:number,key:string,value:number|undefined){const a=definitions(source).get(name)?.args[index];if(!a?.editable||!a.literal||typeof a.literal!=='object'||Array.isArray(a.literal))throw Error('Override argument must be an editable object literal');const o={...a.literal as Record<string,unknown>};if(value===undefined)delete o[key];else if(Number.isFinite(value))o[key]=value;else throw Error('Use a finite number');return replaceSpan(source,a,JSON.stringify(o))}
export function uniqueName(source:string,prefix:string){let n=1;const names=definitions(source);while(names.has(prefix+n)||new RegExp('\\b'+prefix+n+'\\b').test(source))n++;return prefix+n}
export function editDisplay(source:string,names:string[]){const d=definitions(source).get('display');if(!d?.value.editable||!Array.isArray(d.value.literal))throw Error('Display membership is not directly editable in source');return replaceSpan(source,d.value,JSON.stringify([...new Set(names)]))}
export type PendingPoint={point:[number,number,number];expression?:string};
export function appendCommand(source:string,name:string,command:string,args:string[],pending:Record<string,[number,number,number]|PendingPoint>={}){
 if(!/^[A-Za-z_$][\w$]*$/.test(name)||definitions(source).has(name)||!args.every(Boolean))throw Error('Choose a unique name and complete all inputs');
 const declarations=Object.entries(pending).map(([id,p])=>{const data=Array.isArray(p)?{point:p}:p;return 'export const '+id+' = '+(data.expression??'point('+data.point.map(n=>Number(n.toFixed(8))).join(',')+')')+';'});
 declarations.push('export const '+name+' = '+command+'('+args.join(', ')+');');
 return ensureMemberImport(source.trimEnd()+'\n'+declarations.join('\n')+'\n',[...args,...declarations].join(' '))
}


export function ensureNamedImport(source:string,name:string,path:string){
 const f=ts.createSourceFile('project.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 const imported=f.statements.some(st=>ts.isImportDeclaration(st)&&ts.isStringLiteral(st.moduleSpecifier)&&st.moduleSpecifier.text===path&&st.importClause?.namedBindings&&ts.isNamedImports(st.importClause.namedBindings)&&st.importClause.namedBindings.elements.some(e=>e.name.text===name));
 return imported?source:"import {"+name+"} from '"+path+"';\n"+source;
}
function ensureMemberImport(source:string,text:string){
 return text.includes('memberAt(')?ensureNamedImport(source,'memberAt','./core.ts'):source;
}

export function editVisibility(source:string,value:Record<string,unknown>){
 const d=definitions(source).get('visibility');
 if(!d)return source.trimEnd()+'\nexport const visibility = '+JSON.stringify(value)+';\n';
 if(!d.value.editable||typeof d.value.literal!=='object')throw Error('Visibility settings are not directly editable in source');
 return replaceSpan(source,d.value,JSON.stringify(value));
}

// An insertion may split only at a top-level statement boundary. Never move
// existing declarations to satisfy an input chosen later in the file.
export function rewireInput(source:string,consumer:string,index:number,reference:string,root:string,insert?:{name:string;vector:string;vectorRoot:string}){
 const defs=definitions(source),target=defs.get(consumer),arg=target?.args[index];
 if(!target||!arg?.ref||!arg.editable)throw Error('Choose a direct reference input. Edit computed expressions in Script.');
 function earlier(binding:string){
  if(binding===consumer)throw Error('This would create a cycle through '+consumer);
  const prerequisite=defs.get(binding);
  if(!prerequisite||prerequisite.to>target!.from)throw Error(binding+' must be declared before '+consumer+'. Check for a cycle or choose an earlier input.');
 }
 earlier(root);
 if(!insert)return editArgument(source,consumer,index,reference);
 if(reference!==arg.ref)throw Error('The selected input changed. Select it again.');
 earlier(insert.vectorRoot);
 const {name,vector}=insert;
 if(!/^[A-Za-z_$][\w$]*$/.test(name)||defs.has(name)||new RegExp('(^|[^\\w$])'+name.replaceAll('$','\\$')+'([^\\w$]|$)').test(source))throw Error('Choose an unused operation name.');
 const declaration='export const '+name+' = move('+arg.text+', '+vector+');\n';
 const text=replaceSpan(source,arg,name);
 return ensureMemberImport(text.slice(0,target.from)+declaration+text.slice(target.from),vector)
}

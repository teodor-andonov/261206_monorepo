import type {Command} from '../portable-project/core';

// The catalogue displays either a portable design descriptor or an app-side
// operation. Neither GUI handlers nor keyboard preferences enter project code.
export type CommandIdentity=Pick<Command,'name'|'label'|'category'|'icon'>;
export type Shortcut={key:string;label:string;mod?:boolean;shift?:boolean;scope?:'workspace'|'tab'|'escape'|'non-input'};
export type ActionCommand=CommandIdentity&{
 controls?:string[];terms?:string;shortcut?:Shortcut;
 enabled:()=>boolean;run:()=>unknown;
};
export type CatalogueEntry=CommandIdentity&{id:string;enabled:boolean;terms?:string;shortcut?:Shortcut;accessibleLabel?:string;kind:'action'|'design'};

export function actionEntry(action:ActionCommand):CatalogueEntry{
 const {name,label,category,icon,terms,shortcut}=action;
 return {id:'action:'+name,name,label,category,icon,terms,shortcut,kind:'action',accessibleLabel:action.controls?.length?label+' (command)':undefined,enabled:action.enabled()};
}
export function designEntry(command:Command,enabled:boolean):CatalogueEntry{
 const {name,label,category,icon}=command;
 return {id:name,name,label,category,icon,kind:'design',enabled};
}
export function matchesQuery(c:CatalogueEntry,query:string):boolean{
 return query.toLowerCase().trim().split(/\s+/).filter(Boolean).every(t=>
  [c.label,c.name,c.category,c.terms,c.shortcut?.label].join(' ').toLowerCase().includes(t));
}
export function matchesShortcut(s:Shortcut,e:Pick<KeyboardEvent,'key'|'ctrlKey'|'metaKey'|'shiftKey'|'altKey'|'repeat'>):boolean{
 return !e.repeat&&!e.altKey&&!!(e.ctrlKey||e.metaKey)===!!s.mod&&e.shiftKey===!!s.shift&&e.key.toLowerCase()===s.key.toLowerCase();
}
export function commandTitle(c:Pick<CatalogueEntry,'label'|'shortcut'>):string{return c.label+(c.shortcut?' ('+c.shortcut.label+')':'')}

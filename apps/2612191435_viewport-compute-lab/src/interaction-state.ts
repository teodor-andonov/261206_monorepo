export type ActivityKind='draft'|'reference';
export type InteractionMode='normal'|'edit'|'isolate';
export type Activity<S>={kind:ActivityKind;before:S;expanded:boolean};
export function beginActivity<S>(kind:ActivityKind,before:S):Activity<S>{return {kind,before,expanded:false}}
export function expandActivity<S>(activity:Activity<S>|undefined,mode:InteractionMode){
 return activity&&mode!=='normal'?{...activity,expanded:true}:activity;
}
export function effectiveMode(mode:InteractionMode,activity?:Activity<unknown>):InteractionMode{return activity?.expanded?'normal':mode}
export type EscapeAction='cancel-reference'|'cancel-command'|'cancel-drag'|'exit-edit'|'exit-isolate'|'clear-selection';
export function escapeAction(s:{reference:boolean;draft:boolean;drag:boolean;mode:InteractionMode}):EscapeAction{
 return s.reference?'cancel-reference':s.draft?'cancel-command':s.drag?'cancel-drag':s.mode==='edit'?'exit-edit':s.mode==='isolate'?'exit-isolate':'clear-selection';
}
export function canClearOnEmpty(mode:InteractionMode,active:boolean){return mode!=='edit'&&!active}

export type Activity<S>={kind:'draft'|'reference';before:S};
export function beginActivity<S>(kind:Activity<S>['kind'],before:S):Activity<S>{return {kind,before}}
export function escapeAction(s:{reference:boolean;draft:boolean;drag:boolean;exploring:boolean}){
 return s.drag?'cancel-drag':s.reference?'cancel-reference':s.draft?'cancel-command':s.exploring?'back':'clear-selection';
}

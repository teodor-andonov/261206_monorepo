// Whole-document history is deliberately small: one file, bounded snapshots,
// no patch language and no filesystem side effects.
export function createProjectHistory(initial,validate,{limit=40}={}){
 let accepted=structuredClone(initial),selected=null,undo=[],redo=[];
 return {
  current:()=>structuredClone(accepted),
  selection:()=>structuredClone(selected),
  accept(candidate,{beforeSelected=null,afterSelected=null,label='Edit document'}={}){
   validate(candidate);
   if(JSON.stringify(candidate)===JSON.stringify(accepted))return false;
   undo.push({data:accepted,selection:structuredClone(beforeSelected),label});if(undo.length>limit)undo.shift();
   accepted=structuredClone(candidate);selected=structuredClone(afterSelected);redo=[];return true;
  },
  canUndo:()=>undo.length>0,canRedo:()=>redo.length>0,
  undoLabel:()=>undo.at(-1)?.label||'',redoLabel:()=>redo.at(-1)?.label||'',
  undo(){if(!undo.length)return null;const entry=undo.pop();redo.push({data:accepted,selection:selected,label:entry.label});accepted=entry.data;selected=entry.selection;return structuredClone(accepted)},
  redo(){if(!redo.length)return null;const entry=redo.pop();undo.push({data:accepted,selection:selected,label:entry.label});accepted=entry.data;selected=entry.selection;return structuredClone(accepted)},
  reset(next){validate(next);accepted=structuredClone(next);selected=null;undo=[];redo=[];}
 };
}

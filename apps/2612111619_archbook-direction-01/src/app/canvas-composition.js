import { resolveScene } from '../core/scene-representation.js';
import { canvasViewModelIds, viewRect, viewSceneId } from '../tools/project/canvases.js';

const empty = Object.freeze([]);
const sameRecords = (a,b) => a === b || (a?.length === b.length && a.every((record,i)=>record===b[i]));

// The input arrays are the immutable published snapshots. Stable sort is
// explicit: Views first, authored elements second, generated elements last
// for equal zIndex; preserve descriptor order within each collection.
export function orderedElements(elements) {
  return [...elements].sort((a,b)=>(a.zIndex??0)-(b.zIndex??0));
}
export function* elementTree(elements) {
  for (const item of elements ?? []) {
    yield item;
    if (item.type === 'group') yield* elementTree(item.children);
  }
}
function extentFor(canvas,layers) {
  if (canvas.bounds) return {x:0,y:0,...canvas.bounds};
  let x=0,y=0,right=0,bottom=0;
  for (const {rect} of layers) {
    x=Math.min(x,rect.x); y=Math.min(y,rect.y);
    right=Math.max(right,rect.x+rect.width); bottom=Math.max(bottom,rect.y+rect.height);
  }
  return {x,y,width:right-x||297,height:bottom-y||210};
}

// One resolver serves the interactive panel and the saved export. Its cache
// keeps camera/layout edits and unrelated Model publications from rebuilding
// View appearance, without caching any source reads or Runtime freshness.
export function createCanvasComposition() {
  let previous, previousInputs, presentations=new Map();
  return (project, canvas, records=empty, graphics=empty, generatedRecords=empty)=>{
    const inputs=[project,canvas,records,graphics,generatedRecords];
    if (previousInputs?.every((value,i)=>value===inputs[i])) return previous;
    const byModel=new Map();
    for (const record of records) {
      if (!byModel.has(record.modelId)) byModel.set(record.modelId,[]);
      byModel.get(record.modelId).push(record);
    }
    // A live Canvas has separate generated records; export supplies them
    // separately too. They are never mixed into another Canvas's scope.
    byModel.set('canvas:'+canvas.id,generatedRecords);
    const scenes=new Map(canvas.scenes.map(scene=>[scene.id,scene]));
    const nextPresentations=new Map();
    const views=canvas.views.map(view=>{
      const scope=canvasViewModelIds(canvas,view,project);
      const scoped=scope.flatMap(id=>byModel.get(id)??empty);
      const scene=scenes.get(viewSceneId(view));
      if (!scene) throw new Error('Missing Scene for View '+view.name);
      const signature=JSON.stringify([scene,scope,view.annotations]);
      let presentation=presentations.get(view.id);
      if (presentation?.signature!==signature || !sameRecords(presentation.records,scoped)) {
        presentation={signature,records:scoped,representation:resolveScene(scoped,scene),
          view:{models:scope,annotations:view.annotations,legend:scene.legend}};
      }
      nextPresentations.set(view.id,presentation);
      return {key:'view/'+view.id,kind:'view',id:view.id,rect:viewRect(canvas,view),
        source:view,zIndex:view.zIndex??0,presentation};
    });
    const authored=(canvas.elements??[]).map(item=>({key:'authored/'+item.id,kind:'element',
      id:item.id,rect:item,source:item,zIndex:item.zIndex??0}));
    const top=Math.max(0,...views.map(l=>l.zIndex),...authored.map(l=>l.zIndex));
    const generated=graphics.map(item=>({key:'generated/'+item.id,kind:'generated',
      id:item.id,rect:item,source:item,zIndex:item.zIndex??top}));
    const layers=orderedElements([...views,...authored,...generated]).map((layer,order)=>({...layer,order}));
    presentations=nextPresentations;
    previousInputs=inputs;
    previous={layers,views:layers.filter(l=>l.kind==='view'),elements:layers.filter(l=>l.kind!=='view'),
      extent:extentFor(canvas,layers),background:canvas.background,bounded:Boolean(canvas.bounds)};
    return previous;
  };
}

export function visibleOnCanvas(rect,extent) {
  return rect.x<extent.x+extent.width && rect.x+rect.width>extent.x &&
    rect.y<extent.y+extent.height && rect.y+rect.height>extent.y;
}

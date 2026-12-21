import { projectRepresentation, representationLegend, resolveRepresentation } from '../tools/project/representations.js';
import { canvasViewModelIds, viewRect, viewSceneId } from '../tools/project/canvases.js';

const empty = Object.freeze([]);
const sameRecords = (a,b) => a === b || (a?.length === b.length && a.every((record,i)=>record===b[i]));

// The input arrays are the immutable published snapshots. Stable sort is
// explicit: Views first, authored elements second, generated elements last
// for equal zIndex; preserve descriptor order within each collection.
export function orderedElements(elements) {
  return [...elements].sort((a,b)=>(a.zIndex??0)-(b.zIndex??0));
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
  return (project, canvas, records=empty, graphics=empty, generatedRecords=empty, viewRecords)=>{
    const inputs=[project,canvas,records,graphics,generatedRecords,viewRecords];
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
    const issues = [];
    const views=canvas.views.flatMap(view=>{
      const supplied=viewRecords?.get(view.id);
      const scope=supplied ? [...new Set(supplied.map(({modelId})=>modelId))] : canvasViewModelIds(canvas,view,project);
      const scoped=supplied ?? scope.flatMap(id=>byModel.get(id)??empty);
      let scene, camera;
      try {
        if (view.representation) {
          const linked = projectRepresentation(project.project, view.representation.viewId, view.representation.sceneId);
          scene = linked.scene;
          camera = linked.view.camera;
          if (view.paperScale !== undefined) {
            const factor = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 }[project.project.units ?? 'mm'];
            if (camera.projection !== 'orthographic' || !factor) throw new Error('Paper scale requires an orthographic View and supported project units.');
            camera = { ...camera, verticalSize: view.rect.height * view.paperScale / factor };
          }
        } else {
          scene = scenes.get(viewSceneId(view));
          camera = view.camera;
          if (!scene) throw new Error('Missing Canvas Scene.');
        }
      } catch (error) {
        issues.push(view.name + ': ' + error.message);
        return [];
      }
      const signature=JSON.stringify([scene,scope,view.annotations,view.legend]);
      let presentation=presentations.get(view.id);
      if (presentation?.signature!==signature || !sameRecords(presentation.records,scoped)) {
        const representation = resolveRepresentation(scoped, scene);
        presentation={signature,records:scoped,representation,
          view:{models:scope,annotations:view.annotations,
            legend: view.representation ? (view.legend ? representationLegend(representation) : undefined) : scene.legend}};
      }
      nextPresentations.set(view.id,presentation);
      return [{key:'view/'+view.id,kind:'view',id:view.id,rect:viewRect(canvas,view),
        source:{ ...view, camera },zIndex:view.zIndex??0,presentation}];
    });
    const authored=(canvas.elements??[]).map(item=>({key:'authored/'+item.id,kind:'element',
      id:item.id,rect:item,source:item,zIndex:item.zIndex??0}));
    const top=Math.max(0,...views.map(l=>l.zIndex),...authored.map(l=>l.zIndex));
    const generated=graphics.map(item=>({key:'generated/'+item.id,kind:'generated',
      id:item.id,rect:item,source:item,zIndex:item.zIndex??top}));
    const layers=orderedElements([...views,...authored,...generated]).map((layer,order)=>({...layer,order}));
    presentations=nextPresentations;
    previousInputs=inputs;
    previous={layers,issues,views:layers.filter(l=>l.kind==='view'),elements:layers.filter(l=>l.kind!=='view'),
      extent:extentFor(canvas,layers),background:canvas.background,bounded:Boolean(canvas.bounds)};
    return previous;
  };
}

export function visibleOnCanvas(rect,extent) {
  return rect.x<extent.x+extent.width && rect.x+rect.width>extent.x &&
    rect.y<extent.y+extent.height && rect.y+rect.height>extent.y;
}

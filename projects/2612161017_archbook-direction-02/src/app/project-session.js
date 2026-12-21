import { openProject, saveDraft } from '../tools/project/project.js';
import { readJSON } from '../tools/project/files.js';
import { requestQueue } from '../tools/project/request-queue.js';
import { normalizeScene } from '../core/scene-representation.js';
import { validateRepresentations, withRepresentationDefaults } from '../tools/project/representations.js';
import { monitorProject } from './project-monitor.js';
import { exportArtwork, exportCanvasPdf } from './project-operations.js';
import { exportComponent, exportComponentCanvas as exportDrawing, exportComponentView as exportView } from './component-operations.js';
import { componentOwner } from '../tools/project/components.js';
import { resolveCollectionSelection } from '../tools/project/component-views.js';
import { objectKey } from '../core/object-query.js';

const elapsed = ms => (ms / 1000).toFixed(2) + ' s';
const progressCount = ({done,total}) => Number.isFinite(total) && total > 0 ? ' · ' + done + ' of ' + total : '';

// The UI owns presentation and selection commands; this owns the lifetime of
// each opened project and all operations that act on its saved resources.
export function createProjectSession({ context, commands, drafts, createRuntime, createComponents, preferences, locks,
  monitor = monitorProject, report = () => {}, status = () => {}, changed = () => {},
  loadLayout = () => {}, clearPresentation = () => {} }) {
  const { state } = context;
  let active, switching = false;
  const current = owner => active === owner;
  const available = owner => Boolean(owner) && current(owner) && !switching;
  const check = owner => {
    if (!available(owner)) throw new Error('The Project is no longer available.');
  };
  function updateProgress(owner) {
    const build = owner.build;
    if (current(owner) && build) status(build.message + ' · ' + Math.floor((performance.now()-build.startedAt)/1000) + ' s');
  }
  function runtimeEvent(owner, id, value) {
    if (!current(owner)) return;
    if (value.progress) {
      const build = owner.build;
      if (build) {
        const label = id + ' · ' + value.progress.phase;
        if (label !== build.phase) report(label);
        build.phase = label;
        build.message = label + progressCount(value.progress);
        updateProgress(owner);
      }
      return;
    }
    if (value.status === 'building') report('Building ' + id);
    if (value.status === 'ready') {
      const timings = [value.computeMs !== undefined && ('compute ' + elapsed(value.computeMs)),
        value.tessellationMs !== undefined && ('preview ' + elapsed(value.tessellationMs))].filter(Boolean);
      report(id + ' · ' + value.records.length + ' objects' + (timings.length ? ' · ' + timings.join(' · ') : ''));
      for (const diagnostic of value.diagnostics ?? []) report(id + '/' + diagnostic.id + ' · ' + diagnostic.message, 'warning');
    }
    changed();
  }

  async function refreshProject(owner) {
    if (!current(owner)) return;
    const project = await openProject(owner.files);
    if (!current(owner)) return;
    const unique = (entries,id) => entries.filter(({descriptor})=>descriptor.id===id).length===1 ? id : null;
    const modelIds = new Set(), duplicateIds = new Set();
    for (const {descriptor:{id}} of project.models) {
      if (modelIds.has(id)) duplicateIds.add(id);
      modelIds.add(id);
    }
    for (const id of duplicateIds) modelIds.delete(id);
    const paths = new Set(project.tree.map(({path})=>path));
    await drafts.refresh(owner.files, paths);
    if (!current(owner)) return;
    await owner.runtime.refresh(project);
    if (!current(owner)) return;
    const changedComponents = await owner.components?.refresh(project);
    if (!current(owner)) return;
    owner.project = project;
    const objectOwners = new Set([...modelIds, ...(project.components ?? []).map(({ id }) => componentOwner(id))]);
    let selection = state.selection;
    if (selection?.type === 'objects') {
      if (selection.collection && owner.components) {
        const { refs } = resolveCollectionSelection(project.project, owner.components, selection.collection);
        if (!objectOwners.has(componentOwner(selection.collection.componentId))) selection = null;
        else if (refs && (refs.length !== selection.refs.length ||
          refs.some((ref, index) => objectKey(ref) !== objectKey(selection.refs[index])))) selection = { ...selection, refs };
      } else {
        const refs = selection.refs.filter(({modelId})=>objectOwners.has(modelId));
        if (refs.length !== selection.refs.length) selection = refs.length ? {type:'objects',refs} : null;
      }
    } else if ((selection?.type === 'resource' && !paths.has(selection.path)) ||
        (selection?.canvasId && !unique(project.resources.canvas,selection.canvasId))) selection = null;
    const objectIsolation = state.objectIsolation?.filter(({modelId})=>objectOwners.has(modelId));
    const { defaultView, defaultScene, views, scenes } = project.project;
    const activeView = Object.hasOwn(views ?? {}, state.activeView) ? state.activeView : defaultView;
    const activeScene = Object.hasOwn(scenes ?? {}, state.activeScene) ? state.activeScene : defaultScene;
    context.update({ project, selection,
      activeView, activeScene,
      ...(activeView !== state.activeView && { temporaryCamera: null }),
      ...(activeScene !== state.activeScene && { workingVisibility: null, showAll: false }),
      activeModel: modelIds.has(state.activeModel) ? state.activeModel : modelIds.values().next().value ?? null,
      activeCanvas: unique(project.resources.canvas,state.activeCanvas),
      modelIsolation: objectOwners.has(state.modelIsolation) ? state.modelIsolation : null,
      objectIsolation: activeScene === state.activeScene ? objectIsolation ?? null : null });
    requestEvaluation(owner);
    if (owner.autoComponents && changedComponents?.length) {
      for (const id of changedComponents) owner.pendingComponents.add(id);
      queueMicrotask(() => drainComponents(owner));
    }
    for (const diagnostic of project.diagnostics) report(JSON.stringify(diagnostic),'warning');
    return project;
  }
  function refresh(files = active?.files) {
    const owner = active;
    if (!owner || owner.files !== files) return Promise.resolve();
    const operation = owner.refreshTail.then(()=>refreshProject(owner));
    owner.refreshTail = operation.catch(()=>{});
    return operation;
  }

  // Both UI commands and file requests share this lock. A file request
  // already holds the browser lock; it still needs the same local gate.
  function work(execute, owner = active, ownsLock = false) {
    check(owner);
    if (owner.work) throw new Error('An Archbook operation is already running.');
    const controller = owner.lockController = new AbortController();
    const run = () => { check(owner); return execute(owner); };
    const operation = !ownsLock && locks
      ? locks.request(owner.lockName, {signal:controller.signal},run)
      : Promise.resolve().then(run);
    owner.work = operation.finally(()=>{
      owner.work = undefined;
      owner.lockController = undefined;
      if (available(owner)) requestEvaluation(owner);
      queueMicrotask(()=>drainEvaluation(owner));
      queueMicrotask(()=>drainComponents(owner));
      changed();
    });
    changed();
    return owner.work;
  }

  async function performBuild(owner, id, {force=false, agent=false, canvas=false}={}) {
    const build = owner.build = {id, canvas, started:false, startedAt:performance.now(),
      message:id ? 'Preparing build for ' + id : 'Preparing Build All'};
    const timer = setInterval(()=>updateProgress(owner),1000);
    report(build.message); updateProgress(owner); changed();
    try {
      await refresh(owner.files);
      if (build.cancelled || !available(owner)) throw new Error('Build was cancelled.');
      build.started = true;
      if (id) return await (canvas ? owner.runtime.rebuildCanvas(id) : owner.runtime.rebuild(id,{force}));
      report('Building all models');
      const results = await owner.runtime.buildAll();
      report('Checked ' + results.length + ' model packages');
      return results;
    } catch(error) {
      if (agent || !build.cancelled) throw error;
    } finally {
      clearInterval(timer);
      owner.build = undefined;
      changed();
    }
  }
  function cancelBuild(owner=active) {
    const build = owner?.build;
    if (!build) return;
    build.cancelled = true;
    if (!build.started) return;
    if (build.canvas) owner.runtime.cancelCanvas(build.id);
    else if (build.id) owner.runtime.cancel(build.id);
    else owner.runtime.cancelAll();
    report(build.id ? 'Cancelled ' + build.id : 'Cancelled Build All');
  }

  async function modelExport(owner,id,format) {
    report('Exporting ' + id + ' to ' + format.toUpperCase());
    await refresh(owner.files);
    check(owner);
    let phase;
    const result=await owner.runtime.exportModel(id,format,progress=>{
      const message=id+' · '+progress.phase+progressCount(progress);
      if (progress.phase!==phase) report(message); else status(message);
      phase=progress.phase;
    });
    await refresh(owner.files);
    const summary='Wrote '+result.artifacts.join(', ')+' · '+elapsed(result.exportMs);
    if (result.failures?.length) {
      const counts=result.exportedCount+' exported, '+result.failures.length+' failed';
      report([summary+' · '+counts,...result.failures.map(({id,message})=>id+': '+message)].join('\n'),'warning');
    } else report(summary);
    return result;
  }
  async function artworkExport(owner,id,options) {
    report('Exporting Canvas '+id+' to '+options.format.toUpperCase());
    await refresh(owner.files);
    check(owner);
    const result=await exportArtwork(owner.project,owner.runtime,id,options);
    await refresh(owner.files);
    report('Wrote '+result.path+' · '+elapsed(result.exportMs));
    return result;
  }

  async function artworkPdf(owner,ids,options) {
    report('Exporting ' + ids.length + ' Canvases to PDF');
    await refresh(owner.files);
    check(owner);
    const result = await exportCanvasPdf(owner.project, owner.runtime, ids, options);
    await refresh(owner.files);
    report('Wrote ' + result.path + ' · ' + elapsed(result.exportMs));
    return result;
  }

  async function evaluateComponents(owner, id, options) {
    await refresh(owner.files);
    check(owner);
    report(options?.affected ? 'Evaluating affected components' : id ? 'Evaluating ' + id : 'Evaluating all components');
    const { evaluated, targets } = await owner.components.evaluate(id, { ...options, onStatus: changed });
    await refresh(owner.files);
    check(owner);
    const components = owner.components.list();
    const byId = new Map(components.map(component => [component.id, component]));
    const failures = targets.filter(id => byId.get(id)?.status !== 'ready');
    if (failures.length) throw new Error(failures.map(id =>
      id + ': ' + (byId.get(id)?.error ?? 'Source changed during evaluation.')).join('\n'));
    report(evaluated.length ? 'Evaluated ' + evaluated.join(', ') : 'Component results are up to date');
    return { evaluated, components };
  }

  async function exportCollection(owner, id) {
    await refresh(owner.files);
    check(owner);
    const result = await exportComponent(owner.project, owner.components, id);
    report('Wrote ' + result.path);
    return result;
  }

  async function exportComponentView(owner, id, format, options) {
    await refresh(owner.files);
    check(owner);
    const result = await exportView(owner.project, owner.components, id, format, async () => {
      await refresh(owner.files);
      check(owner);
      return owner.project;
    }, options);
    const previewLabel = result.previewCount ? ' (' + result.previewCount + ' from display geometry)' : '';
    report('Wrote ' + result.path + ' · ' + result.exportedCount + ' Objects' + previewLabel);
    for (const { componentId, status } of result.skipped) report(componentId + ': skipped (' + status + ')', 'warning');
    for (const { componentId, id, message } of result.failures) report(componentId + '/' + id + ': ' + message, 'warning');
    return result;
  }

  async function exportComponentCanvas(owner, options) {
    await refresh(owner.files);
    check(owner);
    const result = await exportDrawing(owner.project, owner.components, options, async () => {
      await refresh(owner.files);
      check(owner);
      return owner.project;
    });
    report('Wrote ' + result.path);
    return result;
  }

  function requestEvaluation(owner,force=false) {
    if (!available(owner) || !owner.visible || owner.automatic?.id===owner.visible) return;
    if (!force && !owner.runtime.needsCanvasEvaluation(owner.visible)) return;
    owner.pending={id:owner.visible,force:force || (owner.pending?.id===owner.visible && owner.pending.force)};
    queueMicrotask(()=>drainEvaluation(owner));
  }
  function drainComponents(owner) {
    if (!available(owner) || owner.work || !owner.autoComponents || !owner.pendingComponents.size) return;
    const ids = [...owner.pendingComponents];
    owner.pendingComponents.clear();
    work(() => evaluateComponents(owner, ids, { affected: true }), owner)
      .catch(error => { if (available(owner)) report(error.message, 'error'); });
  }
  function visibleCanvas(id) {
    const owner=active;
    if (!owner || !available(owner)) return;
    if (id && !owner.project.resources.canvas.some(({descriptor})=>descriptor.id===id)) id=undefined;
    if (owner.visible===id) return;
    owner.visible=id;
    if (owner.pending?.id!==id) owner.pending=undefined;
    if (owner.automatic && owner.automatic.id!==id && owner.build?.canvas && owner.build.id===owner.automatic.id) cancelBuild(owner);
    if (id) requestEvaluation(owner,true);
  }
  function drainEvaluation(owner) {
    if (!available(owner) || owner.work || owner.automatic || !owner.pending) return;
    const request=owner.pending;
    owner.pending=undefined;
    if (owner.visible!==request.id || (!request.force && !owner.runtime.needsCanvasEvaluation(request.id))) return;
    owner.automatic=request;
    work(async()=>{
      if (owner.visible===request.id) await performBuild(owner,request.id,{canvas:true});
    },owner).catch(error=>{if(available(owner)) report('Canvas '+request.id+': '+error.message,'error');})
      .finally(()=>{owner.automatic=undefined;queueMicrotask(()=>drainEvaluation(owner));});
  }

  function watch(owner) {
    const {files,runtime}=owner;
    const operations=commands.requestCommands({
      read:()=>({...owner.project,runtime,componentRuntime:owner.components}),
      componentRuntime:owner.components,
      evaluateComponents:(id,options)=>evaluateComponents(owner,id,options),
      exportCollection:id=>exportCollection(owner,id),
      exportComponentView:(id,format,options)=>exportComponentView(owner,id,format,options),
      exportComponentCanvas:options=>exportComponentCanvas(owner,options),
      rebuild:id=>performBuild(owner,id,{agent:true}),
      rebuildCanvas:id=>performBuild(owner,id,{agent:true,canvas:true}),
      exportModel:(id,format)=>modelExport(owner,id,format),
      artwork:(id,options)=>artworkExport(owner,id,options),
      artworkPdf:(ids,options)=>artworkPdf(owner,ids,options),
    });
    let queue;
    owner.stop=monitor(files,()=>available(owner)&&!owner.work ? refresh(files):undefined,async stopped=>{
      if (!available(owner)||owner.work) return;
      if (!locks) throw new Error('The browser does not support coordinating request processing.');
      await locks.request(owner.lockName,{ifAvailable:true},async lock=>{
        if (!lock||stopped()||!available(owner)||owner.work) return;
        if (!queue) {
          await files.mkdir('.agents/requests'); await files.mkdir('.agents/results');
          queue=requestQueue(files,operations,()=>refresh(files),()=>stopped()||!available(owner));
        }
        if (stopped()||!available(owner)||owner.work) return;
        const result=await queue(execute=>{
          if (!stopped()&&available(owner)&&!owner.work) return work(execute,owner,true);
        });
        if (result&&!stopped()&&current(owner)) report('Agent request '+result.requestId+' '+result.status+
          (result.error?' · '+result.error.message:''),result.error?'error':'info');
      });
    },message=>{if(current(owner)) report(message,'warning');});
  }

  async function detach(owner) {
    if (!owner) return;
    owner.pending=undefined; owner.visible=undefined;
    const monitoring=owner.stop?.();
    owner.stop=undefined;
    owner.lockController?.abort();
    cancelBuild(owner);
    await Promise.allSettled([monitoring,owner.work]);
    await owner.refreshTail;
    await preferences.flush();
    if (drafts.entries().length) {
      // A running operation must not cause a newly dirty source to be lost.
      watch(owner);
      throw new Error('Resolve unsaved drafts before switching Projects.');
    }
    owner.runtime.close();
    owner.components?.close();
    active=undefined;
  }
  async function change(next) {
    if (switching) throw new Error('Archbook is already switching project folders.');
    if (drafts.entries().length) throw new Error('Resolve unsaved drafts before switching Projects.');
    switching=true; changed();
    try {
      const project=typeof next==='function'?await next():next;
      if (project && (project.components.length || (!project.models.length && !project.resources.canvas.length)) &&
          !project.diagnostics.some(({ code }) => code === 'invalid-representations')) {
        const raw = await project.files.readText('project.json');
        const authored = validateRepresentations(JSON.parse(raw.replace(/^\uFEFF/, '')));
        const next = withRepresentationDefaults(authored);
        if (JSON.stringify(next) !== JSON.stringify(authored)) {
          await saveDraft(project.files, 'project.json', raw, JSON.stringify(next, null, 2) + '\n');
          project.project = { ...project.project, views: next.views, scenes: next.scenes,
            defaultView: next.defaultView, defaultScene: next.defaultScene };
        }
      }
      let saved;
      if (project?.tree.some(({path,kind})=>path==='workspace.json'&&kind==='file')) {
        try { saved=await readJSON(project.files,'workspace.json'); }
        catch(error){report('Read workspace: '+error.message,'warning');}
        if(saved?.schemaVersion!==1) saved=undefined;
      }
      const reopening = active && project?.project.id === active.project.project.id;
      await detach(active);
      if (reopening) {
        // Preferences may have been flushed while detaching the previous
        // instance of this same project. Rediscover without risking a half-open session.
        try {
          Object.assign(project, await openProject(project.files));
          saved=project.tree.some(({path,kind})=>path==='workspace.json'&&kind==='file')
            ? await readJSON(project.files,'workspace.json'):undefined;
          if(saved?.schemaVersion!==1) saved=undefined;
        } catch(error){report('Reopen refresh: '+error.message,'warning');}
      }
      drafts.clear(); clearPresentation();
      preferences.activate(project?.files,saved);
      if (!project) {
        context.update({project:null,runtime:null,components:null,activeModel:null,activeCanvas:null,activeComponentCanvas:null,selection:null,
          modelIsolation:null,objectIsolation:null,workingScene:{},workingVisibility:null,showAll:false,
          activeView:null,activeScene:null,temporaryCamera:null,viewActivation:0});
        loadLayout();
        return;
      }
      const owner={project,files:project.files,lockName:'archbook:requests:'+project.project.id,refreshTail:Promise.resolve()};
      owner.components=createComponents?.();
      await owner.components?.refresh(project);
      owner.runtime=createRuntime(project,(id,value)=>runtimeEvent(owner,id,value));
      active=owner;
      context.update({project,runtime:owner.runtime,components:owner.components,activeComponentCanvas:null,activeModel:project.models[0]?.descriptor.id??null,
        activeCanvas:null,selection:null,modelIsolation:null,objectIsolation:null,workingScene:normalizeScene(saved?.workingScene??{}),
        workingVisibility:null,showAll:false,activeView:project.project.defaultView,activeScene:project.project.defaultScene,
        temporaryCamera:null,viewActivation:0});
      loadLayout(saved?.layout);
      for (const diagnostic of project.diagnostics) report(JSON.stringify(diagnostic),'warning');
      report('Opened '+project.project.name+' · '+(project.components?.length
        ? project.components.length+' components' : project.models.length+' model packages'));
      watch(owner);
    } finally {switching=false;changed();}
  }

  return {
    get switching(){return switching;},
    get busy(){return switching||Boolean(active?.work);},
    get build(){return active?.build;},
    change,refresh,visibleCanvas,
    get autoComponents() { return Boolean(active?.autoComponents); },
    setAutoComponents(enabled) {
      if (!available(active)) return;
      active.autoComponents = enabled;
      active.pendingComponents = new Set();
      changed();
    },
    work:execute=>work(execute),
    rebuild:(id,options)=>work(owner=>performBuild(owner,id,options)),
    evaluateComponents:(id,options)=>work(owner=>evaluateComponents(owner,id,options)),
    exportCollection:id=>work(owner=>exportCollection(owner,id)),
    exportComponentView:(id,format,options)=>work(owner=>exportComponentView(owner,id,format,options)),
    exportComponentCanvas:options=>work(owner=>exportComponentCanvas(owner,options)),
    cancelBuild:()=>cancelBuild(),
    exportModel:(id,format)=>work(owner=>modelExport(owner,id,format)),
    exportCanvas:(id,options)=>work(owner=>artworkExport(owner,id,options)),
    exportCanvasPdf:(ids,options)=>work(owner=>artworkPdf(owner,ids,options)),
  };
}

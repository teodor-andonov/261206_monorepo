import { openProject } from '../tools/project/project.js';
import { readJSON } from '../tools/project/files.js';
import { requestQueue } from '../tools/project/request-queue.js';
import { normalizeScene } from '../core/scene-representation.js';
import { monitorProject } from './project-monitor.js';
import { exportArtwork, exportCanvasPdf } from './project-operations.js';

const elapsed = ms => (ms / 1000).toFixed(2) + ' s';
const progressCount = ({done,total}) => Number.isFinite(total) && total > 0 ? ' · ' + done + ' of ' + total : '';

// The UI owns presentation and selection commands; this owns the lifetime of
// each opened project and all operations that act on its saved resources.
export function createProjectSession({ context, commands, drafts, createRuntime, preferences, locks,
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
    owner.project = project;
    let selection = state.selection;
    if (selection?.type === 'objects') {
      const refs = selection.refs.filter(({modelId})=>modelIds.has(modelId));
      if (refs.length !== selection.refs.length) selection = refs.length ? {type:'objects',refs} : null;
    } else if ((selection?.type === 'resource' && !paths.has(selection.path)) ||
        (selection?.canvasId && !unique(project.resources.canvas,selection.canvasId))) selection = null;
    const objectIsolation = state.objectIsolation?.filter(({modelId})=>modelIds.has(modelId));
    context.update({ project, selection,
      activeModel: modelIds.has(state.activeModel) ? state.activeModel : modelIds.values().next().value ?? null,
      activeCanvas: unique(project.resources.canvas,state.activeCanvas),
      modelIsolation: modelIds.has(state.modelIsolation) ? state.modelIsolation : null,
      objectIsolation: objectIsolation?.length ? objectIsolation : null });
    requestEvaluation(owner);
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

  function requestEvaluation(owner,force=false) {
    if (!available(owner) || !owner.visible || owner.automatic?.id===owner.visible) return;
    if (!force && !owner.runtime.needsCanvasEvaluation(owner.visible)) return;
    owner.pending={id:owner.visible,force:force || (owner.pending?.id===owner.visible && owner.pending.force)};
    queueMicrotask(()=>drainEvaluation(owner));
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
      read:()=>({...owner.project,runtime}),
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
    active=undefined;
  }
  async function change(next) {
    if (switching) throw new Error('Archbook is already switching project folders.');
    if (drafts.entries().length) throw new Error('Resolve unsaved drafts before switching Projects.');
    switching=true; changed();
    try {
      const project=typeof next==='function'?await next():next;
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
        context.update({project:null,runtime:null,activeModel:null,activeCanvas:null,selection:null,
          modelIsolation:null,objectIsolation:null,workingScene:{}});
        loadLayout();
        return;
      }
      const owner={project,files:project.files,lockName:'archbook:requests:'+project.project.id,refreshTail:Promise.resolve()};
      owner.runtime=createRuntime(project,(id,value)=>runtimeEvent(owner,id,value));
      active=owner;
      context.update({project,runtime:owner.runtime,activeModel:project.models[0]?.descriptor.id??null,
        activeCanvas:null,selection:null,modelIsolation:null,objectIsolation:null,workingScene:normalizeScene(saved?.workingScene??{})});
      loadLayout(saved?.layout);
      for (const diagnostic of project.diagnostics) report(JSON.stringify(diagnostic),'warning');
      report('Opened '+project.project.name+' · '+project.models.length+' model packages');
      watch(owner);
    } finally {switching=false;changed();}
  }

  return {
    get switching(){return switching;},
    get busy(){return switching||Boolean(active?.work);},
    get build(){return active?.build;},
    change,refresh,visibleCanvas,
    work:execute=>work(execute),
    rebuild:(id,options)=>work(owner=>performBuild(owner,id,options)),
    cancelBuild:()=>cancelBuild(),
    exportModel:(id,format)=>work(owner=>modelExport(owner,id,format)),
    exportCanvas:(id,options)=>work(owner=>artworkExport(owner,id,options)),
    exportCanvasPdf:(ids,options)=>work(owner=>artworkPdf(owner,ids,options)),
  };
}

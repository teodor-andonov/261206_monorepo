import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProjectSession } from '../src/app/project-session.js';
import { createWorkspacePreferences } from '../src/app/workspace-preferences.js';
import { createCommands, createContext } from '../src/core/commands.js';
import { requestProjectInspect } from '../src/app/project-operations.js';
import { createSourceDrafts } from '../src/app/source-drafts.js';
import { nodeProjectFiles } from '../scripts/support/node-project-files.js';
import { openProject } from '../src/tools/project/project.js';

const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
async function project(t,id) {
  const root=await mkdtemp(join(tmpdir(),'archbook-session-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const files=nodeProjectFiles(root);
  await files.write('project.json',JSON.stringify({schemaVersion:1,id,name:id,units:'mm'}));
  return openProject(files);
}
function harness({locks, runtimeFactory}={}) {
  const context=createContext(), events=[], watches=[], runtimes=[];
  let session;
  const drafts=createSourceDrafts({currentFiles:()=>context.state.project?.files,
    editable:()=>!session.switching,saved:(_,files)=>session.refresh(files)});
  const prefs=createWorkspacePreferences({layout:()=>({active:'viewer'}),scene:()=>context.state.workingScene});
  const commands=createCommands();
  commands.add({id:'project.inspect',label:'Inspect project',request:requestProjectInspect});
  session=createProjectSession({context,commands,drafts,preferences:prefs,locks,
    createRuntime(project,notify){
      const runtime={project,closed:false,refresh:async p=>{runtime.project=p;},
        close(){runtime.closed=true;},needsCanvasEvaluation:()=>false,
        ...runtimeFactory?.(project,notify)};
      runtime.notify=notify;runtimes.push(runtime);return runtime;
    },
    monitor(files,refresh,process){
      const watcher={files,refresh,process,stopped:false};
      watches.push(watcher);
      return ()=>{watcher.stopped=true;return watcher.task;};
    },
    report:(message,type)=>events.push([message,type]),
  });
  return {session,context,drafts,prefs,events,watches,runtimes};
}
test('one session serialises operations, drains refresh before switch, and ignores late old callbacks',async t=>{
  const a=await project(t,'A'), b=await project(t,'B');
  const wait=deferred(), entered=deferred(), {session,context,watches,runtimes,events,prefs}=harness({
    runtimeFactory:p=>p.project.id==='A'?{async refresh(){entered.resolve();await wait.promise;}}:{},
  });
  await session.change(a);
  const oldRuntime=runtimes[0];
  prefs.rememberCamera({position:[1,2,3]});
  const pending=session.refresh();
  await entered.promise;
  const switching=session.change(b);
  assert.equal(session.switching,true);
  assert.throws(()=>session.work(()=>{}),/no longer available/);
  await assert.rejects(session.change(null),/already switching/);
  wait.resolve(); await pending; await switching;
  assert.equal(context.state.project.project.id,'B');
  assert(oldRuntime.closed);
  assert(watches[0].stopped);
  const count=events.length;
  oldRuntime.notify('obsolete',{status:'ready',records:[{}]});
  assert.equal(events.length,count);
  assert.equal(await watches[0].refresh(),undefined);
  assert.equal(JSON.parse(await a.files.readText('workspace.json')).workingCamera.position[0],1);
  await assert.rejects(b.files.readText('workspace.json'),/ENOENT/);
  await session.change(null);
  assert.equal(context.state.project,null);
  assert(runtimes[1].closed);
  assert.throws(()=>session.work(()=>{}),/no longer available/);
});
test('operation conflicts and close wait for in-flight writes; queued locks cannot start in a new session',async t=>{
  const a=await project(t,'A'), b=await project(t,'B');
  const {session,context}=harness();
  await session.change(a);
  const entered=deferred(), release=deferred();
  const operation=session.work(async()=>{
    entered.resolve();await release.promise;
    await a.files.write('note.txt','finished');await session.refresh(a.files);
  });
  await entered.promise;
  assert.throws(()=>session.work(()=>{}),/already running/);
  const closing=session.change(b);
  assert.equal(context.state.project.project.id,'A');
  release.resolve();await operation;await closing;
  assert.equal(await a.files.readText('note.txt'),'finished');
  assert.equal(context.state.project.project.id,'B');
  await session.change(null);
  let executed=false;
  const queued=harness({locks:{request(name,options,run){
    return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}));
  }}});
  await queued.session.change(a);
  const work=queued.session.work(()=>{executed=true;});
  const rejected=assert.rejects(work,/aborted/);
  await queued.session.change(b);await rejected;
  assert.equal(executed,false);
  assert.equal(queued.context.state.project.project.id,'B');
  await queued.session.change(null);
});
test('unsaved data and failed opening preserve current Project; file requests share the UI gate',async t=>{
  const a=await project(t,'A'),b=await project(t,'B');
  await a.files.write('source.json','{}');
  const locks={async request(name,options,run){return run({name});}};
  const {session,drafts,context,watches,runtimes}=harness({locks});
  await session.change(a);
  const entry=await drafts.load(a.files,'source.json');
  drafts.edit(entry,'{');
  await assert.rejects(session.change(b),/unsaved drafts/);
  assert.equal(context.state.project.project.id,'A');
  await drafts.discard(entry);
  await assert.rejects(session.change(async()=>{throw new Error('cannot open');}),/cannot open/);
  assert.equal(context.state.project.project.id,'A');
  assert(!runtimes[0].closed);
  const name='12345678-1234-1234-1234-123456789012.json';
  await a.files.write('.agents/requests/'+name,JSON.stringify({schemaVersion:1,operations:[{command:'project.inspect'}]}));
  const release=deferred(), entered=deferred();
  const operation=session.work(async()=>{entered.resolve();await release.promise;});
  await entered.promise;
  const watcher=watches[0];
  await watcher.process(()=>watcher.stopped);
  await assert.rejects(a.files.readText('.agents/results/'+name),/ENOENT/);
  release.resolve();await operation;
  await watcher.process(()=>watcher.stopped);
  const result=JSON.parse(await a.files.readText('.agents/results/'+name));
  assert.equal(result.status,'succeeded');
  assert.equal(result.results[0].project.id,'A');
  await session.change(null);
});
test('visible Canvas evaluation is scheduled once, after an active operation, and cancelled on close',async t=>{
  const a=await project(t,'A');
  // The scheduler only uses the saved identity; runtime supplies freshness.
  a.resources.canvas.push({descriptor:{id:'sheet'}});
  const started=deferred(), release=deferred(), buildStarted=deferred(), finished=deferred();
  let builds=0,cancelled=0;
  const {session}=harness({runtimeFactory:()=>({
    async rebuildCanvas(){builds++;buildStarted.resolve();await finished.promise;return {records:[]};},
    cancelCanvas(){cancelled++;finished.resolve();},
    needsCanvasEvaluation:()=>true,
  })});
  await session.change(a);
  const operation=session.work(async()=>{started.resolve();await release.promise;});
  await started.promise;
  session.visibleCanvas('sheet');session.visibleCanvas('sheet');
  assert.equal(builds,0);
  release.resolve();await operation;
  await buildStarted.promise;
  assert.equal(builds,1);
  await session.change(null);
  assert.equal(cancelled,1);
  assert.equal(builds,1);
});

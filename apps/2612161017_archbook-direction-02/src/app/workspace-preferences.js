import { writeJSON } from '../tools/project/files.js';
import { defaultCamera } from '../tools/project/views.js';
import { defaultHeaderCommands } from '../core/header-commands.js';

// Workspace preferences are not authored Model/Canvas sources. Each queued
// write captures its own project and values; the session flushes on detach.
export function createWorkspacePreferences({layout, scene, report=()=>{}}) {
  let files, camera, commands=[...defaultHeaderCommands], timer, writes=Promise.resolve();
  function activate(next,saved) {
    clearTimeout(timer); timer=undefined;
    files=next; camera=saved?.workingCamera??defaultCamera;
    commands=Array.isArray(saved?.headerCommands)?saved.headerCommands:[...defaultHeaderCommands];
  }
  function save(candidate=layout(), nextScene=scene()) {
    if (!files) return Promise.resolve();
    clearTimeout(timer); timer=undefined;
    const destination=files;
    const data=structuredClone({schemaVersion:1,layout:candidate,workingCamera:camera,workingScene:nextScene,headerCommands:commands});
    const write=writes.then(()=>writeJSON(destination,'workspace.json',data));
    writes=write.catch(error=>report('Save workspace: '+error.message,'error'));
    return arguments.length > 1 ? write : writes;
  }
  function rememberCamera(value) {
    if(!files)return;
    camera=value;
    clearTimeout(timer);timer=setTimeout(()=>save(),200);
  }
  return {activate,save,rememberCamera,
    get camera(){return camera;},
    get headerCommands(){return commands;},
    setHeaderCommands(ids){commands=ids;return save();},
    flush(){if(timer!==undefined)save();return writes;},
  };
}

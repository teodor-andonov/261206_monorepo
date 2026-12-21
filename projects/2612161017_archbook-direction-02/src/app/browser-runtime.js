import * as esbuild from 'esbuild-wasm';
import compilerURL from 'esbuild-wasm/esbuild.wasm?url';
import { compileModel } from '../tools/model/load-source.js';
import { createRuntime } from '../tools/model/runtime.js';
import { attachWorker } from '../tools/model/worker-client.js';
import { createComponentRuntime } from '../tools/project/component-runtime.js';

let compiler;
function startWorker() {
  const worker = new Worker(new URL('./model-worker.js', import.meta.url), { type: 'module' });
  return attachWorker((message) => worker.postMessage(message), () => worker.terminate(), (message, error) => {
    worker.addEventListener('message', (event) => message(event.data));
    worker.addEventListener('error', (event) => error(new Error(event.message || 'Model worker failed to start.')));
  });
}
async function compileSource(files, entry) {
  await (compiler ??= esbuild.initialize({ wasmURL: compilerURL }));
  return compileModel(esbuild, files, entry);
}

export const browserRuntime = (project, notify) => createRuntime(project, startWorker, compileSource, notify);

export function browserComponents() {
  let worker;
  const run = (action, payload) => (worker ??= startWorker()).run(action, payload);
  const runtime = createComponentRuntime(compileSource, payload => run('component', payload));
  return { ...runtime, encodeGeometry: payload => run('component-export-view', payload), close: () => worker?.close() };
}

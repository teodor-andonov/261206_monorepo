import * as esbuild from 'esbuild-wasm';
import compilerURL from 'esbuild-wasm/esbuild.wasm?url';
import { compileModel } from '../tools/model/load-source.ts';
import { receiveRequests } from '../tools/model/worker-client.ts';
import { createObjectWorker } from '../tools/project/objects/worker.ts';

import type { ProjectReader } from '../tools/project/files.ts';

async function importSource(code: string): Promise<unknown> {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try { return await import(/* @vite-ignore */ url); }
  finally { URL.revokeObjectURL(url); }
}

let compiler: Promise<void> | undefined;
const objects = createObjectWorker(async (files: ProjectReader, entry: string, validatePath: (path: string) => string) => {
  await (compiler ??= esbuild.initialize({ wasmURL: compilerURL, worker: false }));
  return compileModel(esbuild, files, entry, validatePath);
}, importSource);

receiveRequests(objects,
  handler => self.addEventListener('message', event => handler(event.data)),
  result => self.postMessage(result));

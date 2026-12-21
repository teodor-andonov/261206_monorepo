import { createEvaluator } from '../tools/model/execute.js';
import { exportRhino } from '../tools/model/rhino-export.js';
import { receiveRequests } from '../tools/model/worker-client.js';
import { executeComponent } from '../tools/project/component-execute.js';
import { encodeComponentGeometry } from '../tools/model/component-export.js';

async function importSource(code) {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try { return await import(/* @vite-ignore */ url); }
  finally { URL.revokeObjectURL(url); }
}
const evaluator = createEvaluator(importSource, exportRhino);

receiveRequests((message, report) => message.action === 'component'
  ? executeComponent(importSource, message.payload) : message.action === 'component-export-view'
    ? encodeComponentGeometry(message.payload) : evaluator(message, report),
  (handler) => self.addEventListener('message', (event) => handler(event.data)), (result) => self.postMessage(result));

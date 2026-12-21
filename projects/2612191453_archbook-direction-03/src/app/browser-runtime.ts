import { attachWorker } from '../tools/model/worker-client.ts';
import { createObjectSession, type RuntimeNotice } from '../tools/project/objects/session.ts';

export function browserObjects(notify: (event: RuntimeNotice) => void) {
  const worker = new Worker(new URL('./model-worker.ts', import.meta.url), { type: 'module' });
  const transport = attachWorker(message => worker.postMessage(message), () => worker.terminate(), (message, error) => {
    worker.addEventListener('message', event => message(event.data));
    worker.addEventListener('error', event => error(new Error(event.message || 'Object worker failed to start.')));
  });
  return createObjectSession(transport, notify);
}

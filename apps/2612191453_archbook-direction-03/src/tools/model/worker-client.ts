type Request = { requestId: number; action: string; payload: unknown };
type Response = { requestId: number } & ({ result: unknown } | { error: string } | { progress: unknown });
type Pending = {
  resolve: (result: unknown) => void;
  reject: (error: unknown) => void;
  progress?: (value: unknown) => void;
};

function isEnvelope(value: unknown): value is Record<string, unknown> & { requestId: number } {
  return typeof value === 'object' && value !== null && 'requestId' in value &&
    typeof value.requestId === 'number' && Number.isSafeInteger(value.requestId) && value.requestId > 0;
}

export function attachWorker(
  post: (request: Request) => void,
  terminate: () => void,
  subscribe: (receive: (message: unknown) => void, fail: (error: unknown) => void) => void,
) {
  const pending = new Map<number, Pending>();
  let index = 0;
  let closed = false;
  function rejectAll(error: unknown) {
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
  }
  subscribe(message => {
    if (!isEnvelope(message)) return;
    const request = pending.get(message.requestId);
    if (!request) return;
    if ('progress' in message) {
      request.progress?.(message.progress);
      return;
    }
    pending.delete(message.requestId);
    if (typeof message.error === 'string') request.reject(new Error(message.error));
    else if ('result' in message) request.resolve(message.result);
    else request.reject(new Error('Invalid model worker response.'));
  }, error => {
    closed = true;
    rejectAll(error instanceof Error ? error : new Error('Model worker stopped.'));
  });
  return {
    run(action: string, payload: unknown, progress?: Pending['progress']): Promise<unknown> {
      if (closed) return Promise.reject(new Error('Model worker is closed.'));
      const requestId = ++index;
      return new Promise((resolve, reject) => {
        pending.set(requestId, { resolve, reject, progress });
        try { post({ requestId, action, payload }); }
        catch (error) { pending.delete(requestId); reject(error); }
      });
    },
    close() {
      if (closed) return;
      closed = true;
      terminate();
      rejectAll(new Error('Model operation was cancelled.'));
    },
  };
}

export function receiveRequests(
  evaluate: (request: Request, progress: (value: unknown) => void) => Promise<unknown>,
  subscribe: (handler: (message: unknown) => void) => void,
  send: (response: Response) => void,
) {
  let queue = Promise.resolve();
  subscribe(message => {
    if (!isEnvelope(message)) return;
    const { requestId, action, payload } = message;
    queue = queue.then(async () => {
      try {
        if (typeof action !== 'string') throw new Error('Invalid model worker request.');
        const result = await evaluate({ requestId, action, payload }, progress => send({ requestId, progress }));
        send({ requestId, result });
      } catch (error) {
        send({ requestId, error: error instanceof Error ? error.message : String(error) });
      }
    });
  });
}

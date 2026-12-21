import { isMissingFile, readJSON, writeJSON, type ProjectDirectory, type ProjectReader, type ProjectWriter } from './files.ts';

const requests = '.agents/requests';
const results = '.agents/results';
const requestName = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.json$/;
type Operation = Record<string, unknown> & { command: string };
type Step = Record<string, unknown>;
type Execute = () => Promise<object | void>;
type Command = (operation: Operation) => Execute;

interface Result extends Record<string, unknown> {
  schemaVersion: 1;
  requestId: string;
  status: 'running' | 'interrupted' | 'failed' | 'succeeded';
  startedAt: string;
  finishedAt?: string;
  results: Step[];
  error?: { operationIndex?: number; message: string };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function requestQueue(
  files: ProjectReader & ProjectWriter & ProjectDirectory,
  commands: ReadonlyMap<string, Command>,
  synchronize: () => Promise<unknown>,
  stopped: () => boolean,
) {
  const unwritten = new Map<string, Record<string, unknown>>();
  const completed = new Set<string>();
  const publish = (name: string, result: unknown) => writeJSON(files, results + '/' + name, result);

  async function complete(name: string, result: Record<string, unknown>) {
    unwritten.set(name, result);
    await publish(name, result);
    unwritten.delete(name);
    completed.add(name);
  }

  async function executeRequest(name: string) {
    const result: Result = { schemaVersion: 1, requestId: name.slice(0, -5), status: 'running',
      startedAt: new Date().toISOString(), results: [] };
    let operationIndex: number | undefined;
    try {
      const request = await readJSON(files, requests + '/' + name);
      if (!isRecord(request) || request.schemaVersion !== 1 || !Array.isArray(request.operations) || !request.operations.length) {
        throw new Error('Expected schemaVersion 1 and a nonempty operations array.');
      }
      const operations = request.operations.map((operation: unknown, index) => {
        operationIndex = index;
        const key = isRecord(operation) ? operation.command : undefined;
        const command = typeof key === 'string' ? commands.get(key) : undefined;
        if (!command || typeof key !== 'string' || !isRecord(operation)) throw new Error('Unknown request command: ' + String(key));
        return { key, execute: command({ ...operation, command: key }) };
      });
      operationIndex = undefined;
      if (stopped()) return;
      await publish(name, result);
      await synchronize();
      for (const [index, { key, execute }] of operations.entries()) {
        operationIndex = index;
        if (stopped()) break;
        const step = { command: key, ...await execute() };
        JSON.stringify(step);
        result.results.push(step);
      }
      result.status = stopped() ? 'interrupted' : 'succeeded';
    } catch (error) {
      result.status = stopped() ? 'interrupted' : 'failed';
      result.error = { operationIndex, message: error instanceof Error ? error.message : String(error) };
    }
    if (result.status === 'interrupted' && !result.error) {
      result.error = { operationIndex, message: 'Archbook closed or switched projects during the request.' };
    }
    result.finishedAt = new Date().toISOString();
    await complete(name, result);
    return result;
  }

  return async function processNext(run: (execute: () => Promise<Result | undefined>) => Promise<unknown> = execute => execute()) {
    for (const [name, result] of unwritten) await complete(name, result);
    const entries = await files.list(requests);
    for (const { name } of entries.filter(({ kind, name }) => kind === 'file' && requestName.test(name))
      .sort((a, b) => a.name.localeCompare(b.name))) {
      if (stopped()) return;
      if (completed.has(name)) continue;
      const existing = await readJSON(files, results + '/' + name).catch((error) => {
        if (isMissingFile(error)) return undefined;
        if (error instanceof SyntaxError) return { status: 'invalid', requestId: name.slice(0, -5), schemaVersion: 1, results: [] };
        throw error;
      });
      if (isRecord(existing) && (existing.status === 'running' || existing.status === 'invalid')) {
        await complete(name, { ...existing, status: 'interrupted', finishedAt: new Date().toISOString(),
          error: { message: 'Archbook stopped during execution. Check outputs before submitting a new request.' } });
        continue;
      }
      if (existing === undefined) return run(() => executeRequest(name));
      completed.add(name);
    }
  };
}

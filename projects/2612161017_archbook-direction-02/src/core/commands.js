// Command metadata is declared beside its invocation. UI and file requests
// deliberately have distinct entry points: requests must be explicitly
// authorised and prepared/validated before a batch starts.
export function createCommands() {
  const registry = new Map();
  return {
    add({ id, label, icon, execute, available = () => true, visible = () => true, contextual = false,
      toolbar = Boolean(execute) && !contextual, request, headerId, headerLabel }) {
      if (registry.has(id)) throw new Error('Duplicate command: ' + id);
      if (typeof id !== 'string' || !id || typeof label !== 'string' ||
          (execute !== undefined && typeof execute !== 'function') ||
          (request !== undefined && typeof request !== 'function') ||
          (!execute && !request) || (execute && !icon) ||
          (toolbar && (!execute || contextual))) throw new Error('Invalid command: ' + id);
      registry.set(id, Object.freeze({ id, label, icon, execute, available, visible, contextual, toolbar, request, headerId, headerLabel }));
    },
    get(id) { return registry.get(id); },
    list() { return [...registry.values()].filter(command => command.execute && !command.contextual); },
    async run(id, ...args) {
      const command = registry.get(id);
      if (!command?.execute) throw new Error('Unknown UI command: ' + id);
      if (!command.available(...args)) throw new Error(command.label + ' is unavailable.');
      return command.execute(...args);
    },
    requestCommands(context) {
      return new Map([...registry.values()].filter(command => command.request)
        .map(command => [command.id, operation => command.request(operation, context)]));
    },
  };
}

export function createContext() {
  const listeners = new Set();
  const state = {
    activeModel: null, activeCanvas: null, selection: null, workingScene: {},
    modelIsolation: null, objectIsolation: null, messages: [], consoleWrap: true, revisions: {},
  };
  return {
    state,
    update(changes) {
      Object.assign(state, changes);
      for (const listener of listeners) listener(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

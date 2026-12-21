// Only commands that can execute without a contextual row/item argument are
// candidates. Commands and their availability still come from the registry.
export const defaultHeaderCommands = ['project.open', 'project.create'];
export const headerCandidates = commands => commands.filter(command => command.toolbar);
export function normalizeHeaderCommands(value, commands) {
  const known = new Set(headerCandidates(commands).map(({ id }) => id));
  return [...new Set((Array.isArray(value) ? value : defaultHeaderCommands).filter(id => known.has(id)))];
}
export function moveHeaderCommand(ids, index, offset) {
  const next = [...ids], target = index + offset;
  if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

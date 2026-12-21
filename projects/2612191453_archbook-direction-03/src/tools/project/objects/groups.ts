import type { ObjectType, Project, ProjectGroup } from './project.ts';

export function* projectGroups<T extends { id: string; name: string; children?: readonly T[] }>(
  groups: readonly T[], parents: readonly T[] = [],
): Generator<{ group: T; parents: readonly T[] }> {
  for (const group of groups) {
    yield { group, parents };
    yield* projectGroups(group.children ?? [], [...parents, group]);
  }
}

function groupBranch(project: Project, type: ObjectType, parentId?: string): ProjectGroup[] {
  const groups = (project.groups ??= {});
  const root = (groups[type] ??= []);
  if (parentId === undefined) return root;
  const parent = [...projectGroups(root)].find(({ group }) => group.id === parentId)?.group;
  if (!parent) throw new Error('Missing parent Object group.');
  return (parent.children ??= []);
}

export function addProjectGroup(project: Project, type: ObjectType, name: string, parentId?: string): ProjectGroup {
  const group = { id: crypto.randomUUID(), name };
  groupBranch(project, type, parentId).push(group);
  return group;
}

export function editProjectGroup(project: Project, type: ObjectType, id: string, name: string, parentId?: string) {
  const root = project.groups?.[type] ?? [];
  const entry = [...projectGroups(root)].find(({ group }) => group.id === id);
  if (!entry) throw new Error('Missing Object group.');
  if (parentId === id || [...projectGroups(entry.group.children ?? [])].some(({ group }) => group.id === parentId)) {
    throw new Error('Choose a parent outside the group.');
  }
  const previousParent = entry.parents.at(-1)?.id;
  if (previousParent !== parentId) {
    const from = groupBranch(project, type, previousParent);
    const to = groupBranch(project, type, parentId);
    from.splice(from.indexOf(entry.group), 1);
    to.push(entry.group);
  }
  entry.group.name = name;
}

export function removeProjectGroup(project: Project, type: ObjectType, id: string) {
  const entry = [...projectGroups(project.groups?.[type] ?? [])].find(({ group }) => group.id === id);
  if (!entry) throw new Error('Missing Object group.');
  const parentId = entry.parents.at(-1)?.id;
  const branch = groupBranch(project, type, parentId);
  branch.splice(branch.indexOf(entry.group), 1, ...(entry.group.children ?? []));
  for (const object of project.objects) {
    if (object.type !== type || object.groupId !== id) continue;
    if (parentId === undefined) delete object.groupId;
    else object.groupId = parentId;
  }
}

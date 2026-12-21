import { readFile } from 'node:fs/promises';

const appsRoot = new URL('../', import.meta.url);

async function readJson(url) {
  return JSON.parse(await readFile(url, 'utf8'));
}

export function readProjectCatalog() {
  return readJson(new URL('./catalog.json', import.meta.url));
}

export async function loadCatalog({ includeUnpublished = false } = {}) {
  const [{ projects, externalApps = [] }, source, stageB] = await Promise.all([
    readProjectCatalog(),
    readJson(new URL('../../docs/testlab-source.json', import.meta.url)),
    readJson(new URL('../../docs/stage-b-sources.json', import.meta.url)),
  ]);
  const external = externalApps.filter(app => app.archived !== true).map(app => {
    const { id, title, repo, url, pwa } = app;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id || '') || typeof title !== 'string' || !title.trim()
      || !/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !URL.canParse(url)
      || new URL(url).protocol !== 'https:' || typeof pwa !== 'boolean') {
      throw new Error('Invalid external app: ' + id);
    }
    return { ...app, external: true, folder: 'external:' + id };
  });
  if (new Set(external.map(app => app.folder)).size !== external.length) {
    throw new Error('External app IDs must be unique');
  }
  return {
    externalApps: external,
    projects: await Promise.all(projects.filter(project => includeUnpublished || project.publish).map(async project => {
      const metadata = await readJson(new URL(project.folder + '/package.json', appsRoot)).catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return {};
      });
      return {
        ...project,
        version: metadata.version ?? project.version,
        importedCommit: source.projects[project.folder]?.commit ?? stageB[project.folder]?.commit,
      };
    })),
  };
}

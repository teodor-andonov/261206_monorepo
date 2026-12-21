import { readFile } from 'node:fs/promises';

const projectsRoot = new URL('../', import.meta.url);

async function readJson(url) {
  return JSON.parse(await readFile(url, 'utf8'));
}

export function readProjectCatalog() {
  return readJson(new URL('./catalog.json', import.meta.url));
}

export async function loadCatalog({ includeUnpublished = false } = {}) {
  const [{ projects }, source, stageB] = await Promise.all([
    readProjectCatalog(),
    readJson(new URL('../../docs/testlab-source.json', import.meta.url)),
    readJson(new URL('../../docs/stage-b-sources.json', import.meta.url)),
  ]);
  return {
    projects: await Promise.all(projects.filter(project => includeUnpublished || project.publish).map(async project => {
      const metadata = await readJson(new URL(project.folder + '/package.json', projectsRoot)).catch(error => {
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

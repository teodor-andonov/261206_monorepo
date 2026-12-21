import { lstat, mkdtemp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { loadCatalog } from '../apps/2611142042_testlab/catalog.mjs';
import { assemble, validateCatalog } from './assemble-site.mjs';
import { cache, inputPlan, prepare, root, testProject, withBuildLock } from './prepare-site.mjs';

const [mode, ...options] = process.argv.slice(2);

async function publishDist(prepared, plan) {
  const staging = await mkdtemp(join(cache, '.assemble-'));
  const next = join(staging, 'dist');
  const previous = join(staging, 'previous');
  const dist = join(root, 'dist');
  let preservePrevious = false;
  try {
    await assemble(next, prepared, plan.head, catalog.externalApps);
    const final = await inputPlan((await loadCatalog()).projects);
    if (plan.head !== final.head || plan.key !== final.key) {
      throw new Error('Build inputs changed during assembly. Run the build again.');
    }
    const existing = await lstat(dist).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (existing) {
      if (!existing.isDirectory()) throw new Error('Expected dist to be a directory.');
      await rename(dist, previous);
      preservePrevious = true;
    }
    try {
      await rename(next, dist);
      preservePrevious = false;
    } catch (error) {
      if (existing) {
        await rename(previous, dist);
        preservePrevious = false;
      }
      throw error;
    }
  } finally {
    if (!preservePrevious) await rm(staging, { recursive: true, force: true });
    else console.error('Previous artifact is available at ' + previous);
  }
}

if (!['plan', 'build', 'test'].includes(mode) || options.some(option => option !== '--force') || (options.length && mode !== 'build')) {
  throw new Error('Usage: npm run build [-- --force], npm run test, or npm run build:plan');
}

const catalog = await loadCatalog({ includeUnpublished: true });
validateCatalog(catalog.projects);
const projects = catalog.projects.filter(project => mode === 'test' || project.publish);

if (mode === 'test') {
  for (const project of projects) await testProject(project);
} else if (mode === 'plan') {
  console.log((await inputPlan(projects)).key);
} else {
  await withBuildLock(async () => {
    const plan = await inputPlan(projects);
    const prepared = await prepare(plan, { force: options.includes('--force') || process.env.FORCE_REBUILD === 'true' });
    await publishDist(prepared, plan);
    console.log('Assembled ' + prepared.length + ' catalog entries in dist/');
  });
}

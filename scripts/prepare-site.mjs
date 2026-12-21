import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspaceLockInputs } from './lock-inputs.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const cache = join(root, '.testlab-cache');
const sha = /^[0-9a-f]{40}$/;
const projectFolder = /^\d{10}_[a-z0-9][a-z0-9-]*$/;
const npm = process.env.npm_execpath;

export function git(...args) {
  return execFileSync('git', ['-c', 'core.safecrlf=false', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trimEnd();
}

export function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

export async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

export function writeJson(path, data) {
  return writeFile(path, JSON.stringify(data, null, 2) + '\n');
}

export async function isFile(path) {
  return (await lstat(path).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }))?.isFile() ?? false;
}

const projectPath = project => 'apps/' + project.folder;
const nulList = output => output.split('\0').filter(Boolean);
const startsWithPath = (path, base) => path === base || path.startsWith(base + '/');

function runNpm(args) {
  if (!npm) throw new Error('Run this command through npm.');
  execFileSync(process.execPath, [npm, ...args], { cwd: root, stdio: 'inherit' });
}

export async function inputPlan(projects) {
  const head = git('rev-parse', 'HEAD');
  const tracked = new Set(nulList(git('ls-files', '-z', '--cached')));
  const changed = new Set(nulList(git('diff', 'HEAD', '--name-only', '--no-renames', '-z')));
  const paths = [...new Set([...tracked, ...nulList(git('ls-files', '-z', '--others', '--exclude-standard'))])].sort();
  const toolchain = [
    process.version, process.platform, process.arch,
    npm && execFileSync(process.execPath, [npm, '--version'], { cwd: root, encoding: 'utf8' }).trim(),
    process.env.NODE_ENV ?? '', process.env.NODE_OPTIONS ?? '',
    Object.entries(process.env).filter(([name]) => name.startsWith('VITE_')).sort(),
  ];
  const isCommon = path => [
    'scripts/prepare-site.mjs', 'scripts/lock-inputs.mjs', 'scripts/workspace-dependencies.mjs',
    'scripts/site.mjs', 'package.json', '.npmrc',
  ].some(base => startsWithPath(path, base));
  const commonPaths = paths.filter(isCommon);
  const commonDirty = [...changed].some(isCommon) || commonPaths.some(path => !tracked.has(path));
  const hashes = new Map();
  async function inputs(files) {
    const result = [];
    for (const path of files) {
      if (!hashes.has(path)) {
        const fullPath = join(root, path);
        const hash = await isFile(fullPath) ? digest(await readFile(fullPath)) : null;
        hashes.set(path, hash);
      }
      result.push([path, hashes.get(path)]);
    }
    return result;
  }
  const common = await inputs(commonPaths);
  const lock = await readJson(join(root, 'package-lock.json'));
  const lockDirty = changed.has('package-lock.json') || !tracked.has('package-lock.json');
  const committedLock = lockDirty && tracked.has('package-lock.json')
    ? JSON.parse(git('show', 'HEAD:package-lock.json')) : lock;
  const records = [];
  for (const project of projects) {
    if (!projectFolder.test(project.folder)) throw new Error('Invalid project folder: ' + project.folder);
    const shared = project.sharedInputs ?? [];
    if (!Array.isArray(shared) || shared.some(path => typeof path !== 'string' || !/^shared\/(?:[\w-]+\/)*[\w.-]+$/.test(path)
      || path.split('/').some(segment => segment.startsWith('.')) || !paths.includes(path))) {
      throw new Error(project.folder + ': invalid or missing shared input');
    }
    const base = projectPath(project);
    if (!(await lstat(join(root, base))).isDirectory()) throw new Error(base + ': expected a project directory');
    const envPaths = ['.env', '.env.local', '.env.production', '.env.production.local'].map(name => base + '/' + name);
    const ignoredEnv = [];
    for (const path of envPaths) if (!paths.includes(path) && await isFile(join(root, path))) ignoredEnv.push(path);
    const files = [...paths.filter(path => startsWithPath(path, base)), ...ignoredEnv];
    const scope = workspaceLockInputs(lock, base, { hasManifest: await isFile(join(root, base, 'package.json')) });
    const lockChanged = lockDirty && digest(JSON.stringify(scope.records)) !== digest(JSON.stringify(workspaceLockInputs(committedLock, base, { hasManifest: await isFile(join(root, base, 'package.json')) }).records));
    const dependencyFiles = paths.filter(path => scope.workspaceSources.some(dep => startsWithPath(path, dep)));
    const dependencyInputs = await inputs(dependencyFiles);
    if (scope.conservative) console.warn('Conservative dependency fingerprint for ' + project.folder + ': ' + scope.conservative);
    const ownInputs = await inputs(files);
    const sharedInputs = await inputs([...new Set(shared)].sort());
    if (sharedInputs.some(([, hash]) => !hash)) throw new Error(project.folder + ': missing shared input');
    const dirty = commonDirty || lockChanged || [...changed].some(path => startsWithPath(path, base) || shared.includes(path) || dependencyFiles.includes(path))
      || [...files, ...shared, ...dependencyFiles].some(path => !tracked.has(path));
    const fingerprint = digest(JSON.stringify([common, toolchain, project.type, project.outputDirectory ?? "build", ownInputs, sharedInputs, scope.records, dependencyInputs, dirty]));
    records.push({ project, fingerprint, dirty, files: files.filter(path => tracked.has(path) && hashes.get(path)) });
  }
  return { head, records, key: digest(JSON.stringify(records.map(({ project, fingerprint }) => [project.folder, fingerprint]))) };
}

export async function testProject(project) {
  const path = projectPath(project);
  const directory = join(root, path);
  const manifest = join(directory, 'package.json');
  const scripts = await isFile(manifest) ? (await readJson(manifest)).scripts ?? {} : {};
  if (scripts.test) {
    runNpm(['test', '--workspace', path]);
  } else {
    const tests = (await readdir(join(directory, 'tests')).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return [];
    })).filter(name => name.endsWith('.test.mjs')).sort();
    if (tests.length) {
      execFileSync(process.execPath, ['--test', ...tests.map(name => 'tests/' + name)], { cwd: directory, stdio: 'inherit' });
    }
  }
  if (scripts['test:cad']) runNpm(['run', 'test:cad', '--workspace', path]);
  if (project.type === 'launcher') {
    for (const file of ['site.js', 'prototype-shell.js', 'sw.js']) {
      execFileSync(process.execPath, ['--check', join(directory, file)], { stdio: 'inherit' });
    }
  }
}

async function hasReceipt(directory, { fingerprint, project, dirty }) {
  try {
    const receipt = await readJson(join(directory, 'receipt.json'));
    if (receipt?.fingerprint === fingerprint && receipt.dirty === dirty && sha.test(receipt.commit)
      && (project.type !== 'compiled' || await isFile(join(directory, 'build', 'index.html')))) return receipt;
  } catch (error) {
    if (!(error instanceof SyntaxError) && error.code !== 'ENOENT') throw error;
  }
}

export async function prepare({ head, records }, { force = false } = {}) {
  const prepared = [];
  for (const record of records) {
    const { project, fingerprint, dirty } = record;
    const path = projectPath(project);
    const entry = join(cache, project.folder);
    const output = join(root, path, project.outputDirectory ?? 'build');
    const compiled = project.type === 'compiled';
    let receipt = force ? undefined : await hasReceipt(entry, record);
    const reused = Boolean(receipt);
    if (receipt) {
      console.log('REUSE ' + project.folder + ' (' + receipt.commit.slice(0, 7) + ')');
    } else {
      console.log('PREPARE ' + project.folder);
      await rm(entry, { recursive: true, force: true });
      await testProject(project);
      if (compiled) {
        await rm(output, { recursive: true, force: true });
        runNpm(['run', 'build', '--workspace', path]);
        if (!await isFile(join(output, 'index.html'))) throw new Error(project.folder + ': expected ' + (project.outputDirectory ?? 'build') + '/index.html');
      }
      const pending = await mkdtemp(join(cache, '.prepare-'));
      try {
        if (compiled) await cp(output, join(pending, 'build'), { recursive: true });
        receipt = { fingerprint, dirty, commit: head };
        await writeJson(join(pending, 'receipt.json'), receipt);
        await rename(pending, entry);
      } finally {
        await rm(pending, { recursive: true, force: true });
      }
    }
    if (compiled && reused) {
      await rm(output, { recursive: true, force: true });
      await cp(join(entry, 'build'), output, { recursive: true });
    }
    const sourceCommit = git('log', '-1', '--format=%H', '--', path) || null;
    prepared.push({ ...record, sourceCommit, commit: compiled ? receipt.commit : sourceCommit ?? head, output });
  }
  return prepared;
}

export async function withBuildLock(build) {
  await mkdir(cache, { recursive: true });
  if (!(await lstat(cache)).isDirectory()) throw new Error('Expected .testlab-cache to be a directory.');
  const lock = join(cache, '.building');
  await mkdir(lock).catch(error => {
    if (error.code === 'EEXIST') throw new Error('Another site build has the build lock at .testlab-cache/.building.');
    throw error;
  });
  try {
    await build();
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

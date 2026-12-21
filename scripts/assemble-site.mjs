import { copyFile, cp, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { isFile, readJson, root, writeJson } from './prepare-site.mjs';

const galleryRoute = 'apps';
const routeSegment = /^[a-z0-9][a-z0-9_-]*$/;
const versionPattern = /^\d+\.\d+\.\d+$/;
const skipped = new Set(['node_modules', 'tests', '__pycache__']);
const shellFiles = ['prototype-shell.js', 'prototype-shell.css'];
const themeFile = 'testlab-theme.css';
const retireWorker = "self.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', event => {\n  event.waitUntil(self.registration.unregister());\n});\n";
const themeBoot = `<script>
(() => {
  let preference;
  try { preference = localStorage.getItem('testlab-theme'); } catch {}
  const systemDark = matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme =
    preference === 'light' || preference === 'dark' ? preference : (systemDark ? 'dark' : 'light');
})();
</script>`;

const webPath = path => path.split(sep).join('/');
const relativeUrl = (from, to) => webPath(relative(from, to)).split('/').map(encodeURIComponent).join('/');
const excluded = path => path.split('/').some(part => part.startsWith('.') || skipped.has(part));

export function validateCatalog(projects) {
  const folders = new Set();
  const routes = new Set();
  const aliases = new Set();
  const appIds = new Set();
  let launchers = 0;
  for (const project of projects) {
    const { folder, type, path, standalone, version, appId, formerStandalone } = project;
    if (!/^\d{4}$/.test(appId ?? '') || appId === '0000' || appIds.has(appId)) {
      throw new Error(folder + ': invalid or duplicate app ID');
    }
    appIds.add(appId);
    if (typeof project.publish !== 'boolean') throw new Error(folder + ': expected explicit publication selection');
    if (!/^\d{10}_[a-z0-9][a-z0-9-]*$/.test(folder) || folders.has(folder)) throw new Error('Invalid or duplicate project: ' + folder);
    folders.add(folder);
    const alias = project.legacyFolder ?? folder;
    if (!/^\d{6}(?:\d{4})?_[a-z0-9][a-z0-9-]*$/.test(alias) || aliases.has(alias)) {
      throw new Error(folder + ': invalid or duplicate legacy route');
    }
    aliases.add(alias);
    if (formerStandalone) {
      if (standalone || !project.nativeManifest || !project.nativeWorker
        || !/^[a-z][a-z0-9-]*$/.test(formerStandalone) || formerStandalone === galleryRoute
        || aliases.has(formerStandalone)) {
        throw new Error(folder + ': invalid retired standalone route');
      }
      aliases.add(formerStandalone);
    }
    if (project.outputDirectory !== undefined && project.outputDirectory !== 'dist') {
      throw new Error(folder + ': invalid build output directory');
    }
    if (!project.publish) continue;
    if (type === 'source') {
      if (path || standalone) throw new Error(folder + ': source entries cannot own routes');
      continue;
    }
    if (!path || !path.split('/').every(part => routeSegment.test(part)) || routes.has(path)) {
      throw new Error(folder + ': invalid or duplicate publication route');
    }
    routes.add(path);
    if (type === 'launcher' && path === galleryRoute && !standalone) {
      launchers++;
      continue;
    }
    if (!['static', 'compiled'].includes(type) || !versionPattern.test(version)) throw new Error(folder + ': project type or version is invalid');
    if (standalone ? path.includes('/') || !/^[a-z][a-z0-9-]*$/.test(path) || path === galleryRoute : !/^apps\/(?:\d{6}|\d{10})_[a-z0-9][a-z0-9-]*$/.test(path)) {
      throw new Error(folder + ': invalid route for its PWA scope');
    }
  }
  if (launchers !== 1) throw new Error('Expected one launcher at apps/');
  for (const route of routes) {
    if (aliases.has(route)) throw new Error('Publication route conflicts with a redirect: ' + route);
  }
}

async function filesIn(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await filesIn(path));
    else if (entry.isFile()) files.push(path);
  }
  return files.sort();
}

async function copySource({ project, files }, target) {
  const base = 'apps/' + project.folder + '/';
  const launcher = project.type === 'launcher';
  for (const path of files) {
    const name = path.slice(base.length);
    if (excluded(name)) continue;
    if (launcher && !name.startsWith('icons/') && !['index.html', 'site.js', 'site.css', 'manifest.webmanifest', 'sw.js', ...shellFiles].includes(name)) continue;
    const destination = join(target, name);
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(join(root, path), destination);
  }
}

function isManifestLink(tag) {
  const rel = tag.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  return (rel?.slice(1).find(Boolean) ?? '').toLowerCase().split(/\s+/).includes('manifest');
}

function manifestLinks(markup) {
  return [...markup.matchAll(/<link\b[^>]*>/gi)].map(([tag]) => tag).filter(isManifestLink)
    .map(tag => tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)?.slice(1).find(Boolean) ?? '');
}

export function withoutInstallManifest(markup) {
  return markup.replace(/<link\b[^>]*>/gi, tag => isManifestLink(tag) ? '' : tag);
}

async function redirect(page, target, { directory = false, manifest = false } = {}) {
  const href = relativeUrl(dirname(page), target) + (directory ? '/' : '');
  await mkdir(dirname(page), { recursive: true });
  await writeFile(page, `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${manifest ? '<link rel="manifest" href="./manifest.webmanifest">' : ''}<title>Testlab</title></head>
<body><a id="destination" href="${href}">Continue to Testlab</a><script>
const destination = new URL(document.getElementById('destination').href);
destination.search = location.search;
destination.hash = location.hash;
location.replace(destination.href);
</script></body></html>
`);
}

async function injectShell(file, markup, { project, commit, dirty }, gallery, target, hasTheme) {
  if (!/<\/head>/i.test(markup) || !/<\/body>/i.test(markup)) throw new Error(file + ': expected closing head and body tags');
  const from = dirname(file);
  const stylesheet = relativeUrl(from, join(gallery, 'prototype-shell.css'));
  const script = relativeUrl(from, join(gallery, 'prototype-shell.js'));
  const theme = hasTheme ? `<link rel="stylesheet" href="${relativeUrl(from, join(target, themeFile))}">` : '';
  const badge = `<span class="testlab-release-id" data-version="${project.version}" data-commit="${commit}" title="App version ${project.version}; source/build commit ${commit}${dirty ? ' (local changes)' : ''}">v${project.version} &middot; ${commit.slice(0, 7)}${dirty ? '*' : ''}</span>`;
  await writeFile(file, markup
    .replace(/<\/head>/i, () => `${themeBoot}\n<link rel="stylesheet" href="${stylesheet}">${theme}\n</head>`)
    .replace(/<\/body>/i, () => `${badge}\n<script defer src="${script}"></script>\n</body>`));
}

async function finalizeOffline(target, gallery, files) {
  const worker = join(target, 'sw.js');
  const template = await readFile(worker, 'utf8');
  if (!template.includes('__TESTLAB_OFFLINE_VERSION__') || !template.includes('/*__TESTLAB_OFFLINE_ASSETS__*/ []')) {
    throw new Error(target + ': standalone worker must declare its offline asset placeholders');
  }
  const offline = [
    ...files.filter(file => file !== worker),
    ...shellFiles.map(name => join(gallery, name)),
    ...['house', 'moon', 'sun', 'github'].map(icon => join(gallery, 'icons', 'lucide', icon + '.svg')),
  ];
  const hash = createHash('sha256');
  const urls = [];
  for (const path of offline) {
    const url = relativeUrl(target, path);
    urls.push(url);
    hash.update(url + '\0').update(createHash('sha256').update(await readFile(path)).digest());
  }
  await writeFile(worker, template.replace('__TESTLAB_OFFLINE_VERSION__', hash.digest('hex').slice(0, 24))
    .replace('/*__TESTLAB_OFFLINE_ASSETS__*/ []', () => JSON.stringify(urls)));
}

async function assembleProject(record, output, gallery, galleryId, ids) {
  const { project } = record;
  const target = join(output, project.path);
  const legacyFolder = project.legacyFolder ?? project.folder;
  if (project.type === 'compiled') {
    await cp(record.output, target, {
      recursive: true,
      filter: async file => !excluded(webPath(relative(record.output, file))) && !(await lstat(file)).isSymbolicLink(),
    });
  } else {
    await copySource(record, target);
  }
  const appTheme = join(root, 'apps', project.folder, themeFile);
  const hasTheme = await isFile(appTheme);
  if (hasTheme) await copyFile(appTheme, join(target, themeFile));
  const files = await filesIn(target);
  const pages = files.filter(file => file.endsWith('.html'));
  const index = join(target, 'index.html');
  if (!pages.includes(index)) throw new Error(project.folder + ': missing published index.html');
  const manifests = files.filter(file => file.endsWith('.webmanifest'));
  if (project.standalone || project.formerStandalone) {
    const manifestName = project.nativeManifest ?? 'manifest.webmanifest';
    if (!/^[a-z][a-z0-9-]*\.webmanifest$/.test(manifestName)) throw new Error(project.folder + ': invalid manifest name');
    const manifest = join(target, manifestName);
    if (manifests.length !== 1 || manifests[0] !== manifest) throw new Error(project.folder + ': expected one root manifest');
    if (project.standalone) {
      const { id, scope, start_url: start } = await readJson(manifest);
      const route = new URL(project.path + '/', 'https://example.invalid/261206_monorepo/');
      // Manifest IDs resolve against the origin, unlike scope and start_url.
      if (![route.pathname, galleryId + project.path + '/'].includes(id)
        || ids.has(id) || scope !== './' || start !== './') {
        throw new Error(project.folder + ': invalid standalone identity or scope');
      }
      ids.add(id);
    }
    if (project.nativeWorker && (!/^[a-z][a-z0-9-]*\.js$/.test(project.nativeWorker)
      || !files.includes(join(target, project.nativeWorker)))) {
      throw new Error(project.folder + ': missing native service worker');
    }
  } else if (manifests.length) {
    throw new Error(project.folder + ': ordinary prototypes may not own manifests');
  }
  const { shellPages } = project;
  const relativePages = pages.map(page => webPath(relative(target, page)));
  if (shellPages && (!Array.isArray(shellPages) || !shellPages.includes('index.html') || shellPages.some(page => !relativePages.includes(page)))) {
    throw new Error(project.folder + ': invalid shellPages');
  }
  for (const page of pages) {
    const name = webPath(relative(target, page));
    const markup = await readFile(page, 'utf8');
    const manifests = manifestLinks(markup);
    const expected = (project.standalone || project.formerStandalone) && page === index ? ['./' + (project.nativeManifest ?? 'manifest.webmanifest')] : [];
    if (JSON.stringify(manifests) !== JSON.stringify(expected)) throw new Error(project.folder + ': unexpected manifest link in ' + name);
    // Keep native precache dependencies available for these apps' offline workers.
    if (project.formerStandalone && manifests.length) await writeFile(page, withoutInstallManifest(markup));
    if (!project.nativeWorker && !name.split('/').includes('assets') && (!shellPages || shellPages.includes(name))) {
      await injectShell(page, markup, record, gallery, target, hasTheme);
    }
    await redirect(join(output, legacyFolder, name), page === index ? target : page, { directory: page === index });
    if (project.formerStandalone) {
      await redirect(join(output, project.formerStandalone, name), page === index ? target : page, { directory: page === index });
    }
  }
  if (project.standalone && !project.nativeWorker) await finalizeOffline(target, gallery, files);
  const worker = project.nativeWorker ?? (project.standalone ? 'sw.js' : null);
  if (worker) {
    for (const oldRoute of [legacyFolder, project.formerStandalone].filter(Boolean)) {
      const alias = join(output, oldRoute, worker);
      await mkdir(dirname(alias), { recursive: true });
      await writeFile(alias, retireWorker);
    }
  }
}

export async function assemble(output, prepared, deploymentCommit, externalApps) {
  const launcher = prepared.find(({ project }) => project.type === 'launcher');
  const gallery = join(output, launcher.project.path);
  await copySource(launcher, gallery);
  const manifest = await readJson(join(gallery, 'manifest.webmanifest'));
  if (manifest.scope !== './' || manifest.start_url !== './' || !/^\/[a-z0-9_-]+\/$/.test(manifest.id)) throw new Error('Invalid launcher identity or scope');
  const alias = { ...manifest, start_url: './apps/', scope: './apps/', icons: manifest.icons.map(icon => ({ ...icon, src: './apps/' + icon.src.replace(/^\.\//, '') })) };
  await writeJson(join(output, 'manifest.webmanifest'), alias);
  await redirect(join(output, 'index.html'), gallery, { directory: true, manifest: true });
  await writeFile(join(output, 'sw.js'), retireWorker);
  await writeFile(join(output, '.nojekyll'), '');
  const ids = new Set([manifest.id]);
  const apps = prepared.filter(({ project }) => ['static', 'compiled'].includes(project.type));
  for (const record of apps) await assembleProject(record, output, gallery, manifest.id, ids);
  const projects = prepared.map(({ project, commit, sourceCommit, dirty }) => ({
    ...project, commit, sourceCommit, dirty, deploymentCommit,
  }));
  await writeJson(join(gallery, 'catalog.json'), { commit: deploymentCommit, projects, externalApps });
  const map = fn => Object.fromEntries(apps.flatMap(record => {
    const { folder, legacyFolder } = record.project;
    return [...new Set([folder, legacyFolder ?? folder])].map(key => [key, fn(record)]);
  }));
  await writeJson(join(output, 'release.json'), {
    commit: deploymentCommit,
    projects: map(({ project }) => project.version),
    projectCommits: map(({ commit }) => commit),
    sourceCommits: map(({ sourceCommit }) => sourceCommit),
    projectPaths: map(({ project }) => project.path + '/'),
    dirtyProjects: prepared.filter(record => record.dirty).map(({ project }) => project.folder),
    standaloneApps: apps.filter(({ project }) => project.standalone).map(({ project }) => project.folder),
  });
}

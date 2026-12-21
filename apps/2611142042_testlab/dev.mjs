import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { loadCatalog, readProjectCatalog } from './catalog.mjs';
import { withoutInstallManifest } from '../../scripts/assemble-site.mjs';

const appsRoot = new URL('../', import.meta.url);
const dist = process.argv.includes('--dist') ? new URL('../../dist/', import.meta.url) : null;
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
};

function serve(request, response, file, body) {
  response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' })
    .end(request.method === 'HEAD' ? undefined : body);
}

function assetUrl(path, base) {
  return new URL('./' + path.split('/').map(encodeURIComponent).join('/'), base);
}

async function preview(request, response, path, search) {
  const resource = assetUrl(path.slice(1), dist);
  const directory = path.endsWith('/') || (await stat(resource)).isDirectory();
  if (directory && !path.endsWith('/')) {
    response.writeHead(302, { Location: path + '/' + search }).end();
    return;
  }
  const file = directory ? new URL('index.html', resource) : resource;
  serve(request, response, file.pathname, await readFile(file));
}

if (dist && !(await stat(new URL('index.html', dist)).catch(() => null))?.isFile()) {
  throw new Error('Run npm run build to assemble dist/ before starting preview.');
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    if (path.includes('//') || path.split('/').some(segment => segment.startsWith('.') || /[\\:%?#]/.test(segment))) {
      response.writeHead(400).end();
      return;
    }
    if (dist) {
      await preview(request, response, path, url.search);
      return;
    }
    if (path === '/') {
      response.writeHead(302, { Location: './apps/' + url.search }).end();
      return;
    }
    if (path === '/apps/catalog.json') {
      const catalog = await loadCatalog({ includeUnpublished: true });
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        .end(JSON.stringify(catalog));
      return;
    }
    const catalog = await readProjectCatalog();
    const project = catalog.projects
      .filter(entry => entry.path && ['launcher', 'static', 'compiled'].includes(entry.type))
      .sort((a, b) => b.path.length - a.path.length)
      .find(entry => path === '/' + entry.path || path.startsWith('/' + entry.path + '/'));
    if (!project) {
      response.writeHead(404).end('Project not found');
      return;
    }
    if (path === '/' + project.path) {
      response.writeHead(302, { Location: path + '/' + url.search }).end();
      return;
    }
    let file = path.slice(project.path.length + 2);
    if (!file || file.endsWith('/')) file += 'index.html';
    const source = new URL(project.folder + '/', appsRoot);
    const output = project.type === 'compiled' ? new URL((project.outputDirectory ?? 'build') + '/', source) : source;
    if (project.type === 'compiled' && !(await stat(new URL('index.html', output)).catch(() => null))?.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        .end('Build this project first: npm run build --workspace apps/' + project.folder);
      return;
    }
    const previewShell = project.type !== 'launcher' && !project.nativeWorker && project.publish && extname(file) === '.html'
      && !file.split('/').includes('assets') && (!project.shellPages || project.shellPages.includes(file));
    const assetRoot = file === 'testlab-theme.css' ? source : output;
    const body = await readFile(assetUrl(file, assetRoot));
    let content = body;
    if (project.formerStandalone && file === 'index.html') content = withoutInstallManifest(body.toString());
    if (previewShell) {
      const hasTheme = await stat(new URL('testlab-theme.css', source)).then(info => info.isFile(), () => false);
      const styles = '<link rel="stylesheet" href="/apps/prototype-shell.css">'
        + (hasTheme ? '<link rel="stylesheet" href="/' + project.path + '/testlab-theme.css">' : '');
      content = body.toString().replace('</head>', styles + '</head>')
        .replace('</body>', '<script defer src="/apps/prototype-shell.js"></script></body>');
    }
    serve(request, response, file, content);
  } catch (error) {
    const status = error instanceof URIError ? 400 : ['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code) ? 404 : 500;
    if (status === 500) console.error(error);
    response.writeHead(status).end();
  }
});

server.listen(Number(process.env.TESTLAB_PORT ?? 4173), '127.0.0.1', () => {
  console.log('Testlab preview at http://127.0.0.1:' + server.address().port + (dist ? '/' : '/apps/'));
});

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { loadCatalog, readProjectCatalog } from './catalog.mjs';

const projectsRoot = new URL('../', import.meta.url);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    if (path.split('/').some(segment => segment.startsWith('.') || /[\\:%?#]/.test(segment))) {
      response.writeHead(400).end();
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
    const source = new URL(project.folder + '/', projectsRoot);
    const output = project.type === 'compiled' ? new URL('build/', source) : source;
    if (project.type === 'compiled' && !(await stat(new URL('index.html', output)).catch(() => null))?.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        .end('Build this project first: npm run build --workspace projects/' + project.folder);
      return;
    }
    const previewShell = project.type !== 'launcher' && project.publish && extname(file) === '.html'
      && !file.split('/').includes('assets') && (!project.shellPages || project.shellPages.includes(file));
    const assetRoot = file === 'testlab-theme.css' ? source : output;
    const body = await readFile(new URL('./' + file.split('/').map(encodeURIComponent).join('/'), assetRoot));
    let content = body;
    if (previewShell) {
      const hasTheme = await stat(new URL('testlab-theme.css', source)).then(info => info.isFile(), () => false);
      const styles = '<link rel="stylesheet" href="/apps/prototype-shell.css">'
        + (hasTheme ? '<link rel="stylesheet" href="/' + project.path + '/testlab-theme.css">' : '');
      content = body.toString().replace('</head>', styles + '</head>')
        .replace('</body>', '<script defer src="/apps/prototype-shell.js"></script></body>');
    }
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' })
      .end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    const status = error instanceof URIError ? 400 : ['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code) ? 404 : 500;
    if (status === 500) console.error(error);
    response.writeHead(status).end();
  }
});

server.listen(Number(process.env.TESTLAB_PORT ?? 4173), '127.0.0.1', () => {
  console.log('Testlab preview at http://127.0.0.1:' + server.address().port + '/apps/');
});

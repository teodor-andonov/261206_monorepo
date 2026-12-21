import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';

const files = ["index.html", "manifest.webmanifest", "sw.js", "pwa-update.js", "icons/icon.svg", "icons/icon-maskable.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-192.png", "icons/icon-maskable-512.png", ".nojekyll"];
function git(args, options = {}) {
  const result = spawnSync('git', args, { encoding: 'utf8', ...options });
  if (result.status !== 0) throw new Error(result.stderr || `git ${args[0]} failed`);
  return result.stdout.trim();
}

if (git(['branch', '--show-current']) !== 'main-local') throw new Error('Prepare releases from main-local only.');
if (git(['status', '--porcelain'])) throw new Error('Commit or resolve source changes before preparing a release.');

// Install the guard inside .git so it survives branch changes and never ships publicly.
const hooks = resolve(git(['rev-parse', '--git-path', 'hooks']));
mkdirSync(hooks, { recursive: true });
const hookPath = join(hooks, 'pre-push');
const hook = readFileSync('scripts/pre-push', 'utf8');
try {
  const existing = readFileSync(hookPath, 'utf8');
  if (existing !== hook && !existing.includes('Graphic Pad runtime-only push guard')) {
    throw new Error('Existing pre-push hook found; combine it with scripts/pre-push before releasing.');
  }
} catch (error) { if (error.code !== 'ENOENT') throw error; }
if (spawnSync('git', ['config', '--get', 'core.hooksPath'], { encoding: 'utf8' }).stdout.trim()) {
  throw new Error('Custom core.hooksPath is configured; install the runtime-only guard there first.');
}
writeFileSync(hookPath, hook, { mode: 0o755 });

let previous = spawnSync('git', ['rev-parse', '--verify', 'refs/heads/main'], { encoding: 'utf8' });
previous = previous.status === 0 ? previous.stdout.trim() : '';
// Refuse to attach runtime history to a source commit, even accidentally.
if (previous) {
  const baseline=readFileSync(resolve(git(['rev-parse','--git-path','graphic-pad-release-base'])),'utf8').trim();
  git(['merge-base','--is-ancestor',baseline,previous]);
  for (const commit of git(['rev-list', previous, '^'+baseline]).split('\n').filter(Boolean)) {
    const paths = git(['ls-tree', '-r', '--name-only', commit]).split('\n');
    if (paths.some(path => !files.includes(path))) throw new Error('main contains source or unexpected files. Refusing release.');
  }
}

const temporary = mkdtempSync(join(tmpdir(), 'graphic-pad-release-'));
try {
  const options = { env: { ...process.env, GIT_INDEX_FILE: join(temporary, 'index') } };
  git(['read-tree', '--empty'], options);
  for (const file of files) {
    const bytes = file === '.nojekyll' ? Buffer.alloc(0) : readFileSync(join('dist', file));
    const blob = git(['hash-object', '-w', '--stdin'], { input: bytes });
    git(['update-index', '--add', '--cacheinfo', `100644,${blob},${file}`], options);
  }
  const tree = git(['write-tree'], options);
  if (previous && git(['rev-parse', `${previous}^{tree}`]) === tree) {
    console.log('Published branch already matches this build. Nothing changed.');
  } else {
    const commit = git(['commit-tree', tree, ...(previous ? ['-p', previous] : []), '-m', 'Publish Graphic Pad PWA']);
    git(['update-ref', 'refs/heads/main', commit, previous || '0'.repeat(commit.length)]);
    console.log(`Prepared runtime-only main: ${commit.slice(0, 12)}`);
  }
  console.log(git(['ls-tree', '-r', '--name-only', 'main']));
  console.log('Source remains on main-local. Nothing uploaded. To publish: git push origin main');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

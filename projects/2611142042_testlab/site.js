const list = document.getElementById('prototypeList');
const standaloneList = document.getElementById('standaloneList');
const standaloneCount = document.getElementById('standaloneCount');
const standaloneSearch = document.getElementById('standaloneFilterInput');
const standaloneNotice = document.getElementById('standaloneNotice');
const standaloneViewControls = document.getElementById('standaloneViewControls');
const lists = [list, standaloneList];
let standaloneProjects = [], localStandalone = [];
let standaloneState = 'loading';
let catalogReady = false;
const count = document.getElementById('projectCount');
const search = document.getElementById('filterInput');
const empty = document.getElementById('emptyNotice');
let projects = [];
const VIEW_KEY = 'testlab-gallery-view';
const views = ['cards','small','icons','list','table'];
let view = 'cards';
const STANDALONE_VIEW_KEY = 'testlab-standalone-view';
let standaloneView = 'cards';
try { const stored = localStorage.getItem(STANDALONE_VIEW_KEY); if (views.includes(stored)) standaloneView = stored; } catch {}
try { const stored = localStorage.getItem(VIEW_KEY); if (views.includes(stored)) view = stored; } catch {}
const viewControls = document.getElementById('viewControls');
function setView(next) {
  if (!views.includes(next)) return;
  view = next;
  try { localStorage.setItem(VIEW_KEY, view); } catch {}
  render();
}
viewControls.addEventListener('click', event => { const button = event.target.closest('button[data-view]'); if (button) setView(button.dataset.view); });
standaloneViewControls.addEventListener('click', event => {
  const button = event.target.closest('button[data-view]');
  if (!button || !views.includes(button.dataset.view)) return;
  standaloneView = button.dataset.view;
  try { localStorage.setItem(STANDALONE_VIEW_KEY, standaloneView); } catch {}
  render();
});
const PIN_KEY = 'testlab-pinned-prototypes';
const pinId = project => project.legacyFolder ?? project.folder;
let pinned = new Set();
try {
  const stored = JSON.parse(localStorage.getItem(PIN_KEY) || '[]');
  if (Array.isArray(stored)) pinned = new Set(stored.filter(value => typeof value === 'string'));
} catch {}
function togglePin(folder, restoreFocus = false) {
  if (pinned.has(folder)) pinned.delete(folder); else pinned.add(folder);
  try { localStorage.setItem(PIN_KEY, JSON.stringify([...pinned])); } catch {}
  render();
  if (restoreFocus) lists.flatMap(grid => [...grid.querySelectorAll('.pin-button')]).find(button => button.dataset.folder === folder)?.focus({preventScroll:true});
}
window.addEventListener('storage', event => {
  if (event.key === VIEW_KEY) { view = views.includes(event.newValue) ? event.newValue : 'cards'; render(); return; }
  if (event.key === STANDALONE_VIEW_KEY) { standaloneView = views.includes(event.newValue) ? event.newValue : 'cards'; render(); return; }
  if (event.key !== PIN_KEY) return;
  try {
    const stored = JSON.parse(event.newValue || '[]');
    pinned = new Set(Array.isArray(stored) ? stored.filter(value => typeof value === 'string') : []);
    render();
  } catch {}
});
const dateLabel = input => {
  const match = /^(\d{2})(\d{2})(\d{2})$/.exec(String(input));
  if (!match) return String(input);
  return `${match[3]}.${match[2]}.20${match[1]}`;
};
const timestampLabel = value => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(date);
};
function iconElement(project) {
  const span = document.createElement('span');
  span.className = 'app-icon';
  span.setAttribute('aria-hidden','true');
  const name = /^[a-z0-9-]+$/.test(project.icon || '') ? project.icon : 'box';
  span.style.setProperty('--icon', "url('./icons/lucide/" + name + ".svg')");
  return span;
}
const repositoryUrl = 'https://github.com/teodor-andonov/';
const projectSourceRoot = repositoryUrl + '261206_monorepo';
function projectHref(project) {
  if (project.repository) return pagesHref(project.repository);
  if (!project.path || !['launcher', 'static', 'compiled'].includes(project.type)) {
    if (project.docs) {
      const file = [project.folder, ...project.docs.split('/')].map(encodeURIComponent).join('/');
      return projectSourceRoot + '/blob/main/projects/' + file;
    }
    return sourceHref(project);
  }
  const path = '../' + project.path.split('/').map(encodeURIComponent).join('/') + '/';
  const revision = project.deploymentCommit || project.commit;
  return path + (revision ? '?v=' + encodeURIComponent(revision.slice(0, 7)) : '');
}
function sourceHref(project) {
  return project.repository
    ? repositoryUrl + encodeURIComponent(project.repository)
    : projectSourceRoot + '/tree/main/projects/' + encodeURIComponent(project.folder);
}
function sourceLink(project) {
  const link = document.createElement('a');
  link.className = 'source-link';
  link.href = sourceHref(project);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = project.repository ? 'Open GitHub repository' : 'Open project folder on GitHub';
  link.setAttribute('aria-label', link.title + ': ' + project.title + ' (new tab)');
  const icon = document.createElement('span');
  icon.className = 'source-icon';
  icon.setAttribute('aria-hidden', 'true');
  link.append(icon);
  return link;
}
function projectCard(project) {
  const card = document.createElement('a');
  card.className = 'project-card';
  card.href = projectHref(project);
  const header = document.createElement('div');
  header.className = 'card-head';
  const number = document.createElement('span');
  number.className = 'card-number';
  number.textContent = dateLabel(project.date);
  const status = document.createElement('span');
  status.className = 'status';
  const dot = document.createElement('span');
  dot.className = 'status-dot';
  status.append(dot, document.createTextNode((project.status || 'Prototype').toUpperCase()));
  header.append(number, status);
  const symbol = document.createElement('div');
  symbol.className = 'card-symbol'; symbol.setAttribute('aria-hidden', 'true');
  symbol.append(iconElement(project));
  const bottom = document.createElement('div');
  bottom.className = 'card-bottom';
  const category = document.createElement('div');
  category.className = 'card-category';
  category.textContent = [project.category, ...(project.tags || []).slice(0, 1)].filter(Boolean).join(' · ');
  const titleRow = document.createElement('div');
  titleRow.className = 'card-title-row';
  const title = document.createElement('h3'); title.textContent = project.title;
  titleRow.append(title);
  const summary = document.createElement('p'); summary.textContent = project.description || '';
  const facts = document.createElement('dl');
  facts.className = 'card-facts';
  for (const [label, value] of [
    ['Created', timestampLabel(project.createdAt)],
    ['Updated', timestampLabel(project.updatedAt)],
    ['Version', project.version ? 'v' + project.version : '—']
  ]) {
    const item = document.createElement('div');
    const term = document.createElement('dt'); term.textContent = label;
    const detail = document.createElement('dd'); detail.textContent = value;
    if (label !== 'Version') detail.title = project[label === 'Created' ? 'createdAt' : 'updatedAt'] || 'Not available';
    item.append(term, detail);
    facts.append(item);
  }
  bottom.append(category, titleRow, summary, facts);
  card.append(header, symbol, bottom);
  const tile = document.createElement('div');
  tile.className = 'project-tile';
  tile.append(card, sourceLink(project), pinButton(project));
  return tile;
}
function projectIcon(project) {
  const tile = document.createElement('div');
  tile.className = 'project-tile';
  const card = document.createElement('a');
  card.className = 'project-card icon-card';
  card.href = projectHref(project);
  card.title = project.title;
  card.setAttribute('aria-label', project.title);
  const words = project.title.match(/[\p{L}\p{N}]+/gu) || ['?'];
  const initials = document.createElement('span');
  initials.className = 'icon-initials';
  initials.setAttribute('aria-hidden', 'true');
  initials.textContent = (words.length === 1 ? words[0].slice(0,2) : words.slice(0,3).map(word => word[0]).join('')).toUpperCase();
  card.append(iconElement(project), initials);
  tile.append(card, sourceLink(project), pinButton(project));
  return tile;
}
function pinButton(project) {
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.className = 'pin-button';
  pin.dataset.folder = pinId(project);
  const isPinned = pinned.has(pinId(project));
  pin.setAttribute('aria-pressed', String(isPinned));
  pin.setAttribute('aria-label', (isPinned ? 'Unpin ' : 'Pin ') + project.title);
  pin.title = (isPinned ? 'Unpin ' : 'Pin ') + project.title;
  pin.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 3 5 5-3 1-4 4v4l-2 2-7-7 2-2h4l4-4 1-3Z"/><path d="m8.5 15.5-5 5"/></svg>';
  pin.addEventListener('click', event => togglePin(pinId(project), event.detail === 0));
  return pin;
}
function projectTable(items) {
  const table = document.createElement('table');
  table.className = 'prototype-table';
  const head = table.createTHead().insertRow();
  for (const label of ['App','Category','Created','Updated','Version','Status','Source','Pin']) {
    const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; head.append(th);
  }
  const body = table.createTBody();
  for (const project of items) {
    const row = body.insertRow();
    const titleCell = row.insertCell();
    const link = document.createElement('a'); link.href = projectHref(project);
    link.className = 'table-app'; link.append(iconElement(project), document.createTextNode(project.title));
    titleCell.append(link);
    for (const value of [project.category, timestampLabel(project.createdAt), timestampLabel(project.updatedAt), project.version ? 'v'+project.version : '—', project.status]) {
      row.insertCell().textContent = value || '—';
    }
    row.insertCell().append(sourceLink(project));
    row.insertCell().append(pinButton(project));
  }
  return table;
}
// Touch has no hover: hold an app to expose its source and pin controls without opening it.
let hold = null;
let revealed = null;
let suppressLink = null;
function clearHold() {
  if (hold) clearTimeout(hold.timer);
  hold = null;
}
function hideRevealed() {
  revealed?.classList.remove('pin-revealed');
  revealed = null;
}
function revealPin(link) {
  const tile = link.closest('.project-tile, tr');
  if (!tile) return;
  hideRevealed();
  revealed = tile;
  tile.classList.add('pin-revealed');
  suppressLink = link;
}
document.addEventListener('pointerdown', event => {
  clearHold();
  suppressLink = null;
  if (revealed && !revealed.contains(event.target)) hideRevealed();
  if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
  const link = event.target.closest('.project-card, .table-app');
  if (!link || !lists.some(grid => grid.contains(link))) return;
  const start = {id:event.pointerId,x:event.clientX,y:event.clientY,link,timer:null};
  start.timer = setTimeout(() => {
    if (hold === start) revealPin(link);
  }, 500);
  hold = start;
});
document.addEventListener('pointermove', event => {
  if (hold && event.pointerId === hold.id && Math.hypot(event.clientX-hold.x,event.clientY-hold.y) > 10) clearHold();
}, {passive:true});
for (const type of ['pointerup','pointercancel']) document.addEventListener(type, event => {
  if (hold?.id === event.pointerId) clearHold();
});
for (const grid of lists) grid.addEventListener('contextmenu', event => {
  const link = event.target.closest('.project-card, .table-app');
  if (link && (hold?.link === link || suppressLink === link || event.pointerType === 'touch' || event.pointerType === 'pen')) {
    event.preventDefault();
    revealPin(link);
    clearHold();
  }
});
for (const grid of lists) grid.addEventListener('click', event => {
  const link = event.target.closest('.project-card, .table-app');
  if (link && suppressLink === link) {
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressLink = null;
  }
}, true);
document.addEventListener('keydown', event => { if (event.key === 'Escape') hideRevealed(); });

function pagesHref(name) {
  const root = 'https://teodor-andonov.github.io/';
  return name.toLowerCase() === 'teodor-andonov.github.io' ? root : root + encodeURIComponent(name) + '/';
}
function toStandalone(repo) {
  if (!repo || repo.private !== false || repo.has_pages !== true || typeof repo.name !== 'string' ||
      !/^[A-Za-z0-9_.-]+$/.test(repo.name) || repo.name === '.' || repo.name === '..' ||
      ['261114_testlab', '261206_monorepo'].includes(repo.name.toLowerCase()) || !Number.isSafeInteger(repo.id)) return null;
  const createdAt = typeof repo.created_at === 'string' ? repo.created_at : '';
  const date = /^\d{4}-\d{2}-\d{2}/.test(createdAt) ? createdAt.slice(2,10).replaceAll('-','') : '';
  const slug = repo.name.replace(/^\d{6}(?:-\d{4})?[_-]/,'');
  const title = slug.replace(/[-_]+/g,' ').replace(/\b[a-z]/g, letter => letter.toUpperCase()).trim() || repo.name;
  return {
    folder: 'standalone:' + repo.id, repository: repo.name, title, date,
    description: typeof repo.description === 'string' ? repo.description : '',
    category: 'GitHub Pages', tags: [], icon: 'github',
    status: repo.archived ? 'Archived' : 'Pages',
    createdAt, updatedAt: typeof repo.pushed_at === 'string' ? repo.pushed_at : '',
  };
}
async function fetchPagesRepositories(fetcher) {
  const found = new Map();
  for (let page = 1; ; page++) {
    const response = await fetcher('https://api.github.com/users/teodor-andonov/repos?type=owner&sort=full_name&direction=asc&per_page=100&page=' + page);
    if (!response.ok) throw new Error('GitHub HTTP ' + response.status);
    const repos = await response.json();
    if (!Array.isArray(repos) || repos.some(repo => !repo || typeof repo.has_pages !== 'boolean')) throw new Error('Invalid repository response');
    for (const repo of repos) {
      const project = toStandalone(repo);
      if (project) found.set(project.folder, repo);
    }
    if (repos.length < 100) return [...found.values()];
  }
}
const STANDALONE_CACHE_KEY = 'testlab-standalone-pages-v1';
function renderGrid(items, grid, counter, filter, controls, selectedView) {
  const needle = filter.value.trim().toLocaleLowerCase();
  const displayed = items.filter(project => [project.title, project.description, project.repository, project.folder, project.category, project.status, ...(project.tags || [])].some(value => String(value || '').toLocaleLowerCase().includes(needle)));
  displayed.sort((a,b) => Number(pinned.has(pinId(b))) - Number(pinned.has(pinId(a)))
    || String(b.date).localeCompare(String(a.date))
    || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    || a.folder.localeCompare(b.folder));
  grid.dataset.view = selectedView;
  for (const button of controls.querySelectorAll('button[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === selectedView));
  grid.replaceChildren(...(selectedView === 'table' && displayed.length ? [projectTable(displayed)] : displayed.map(selectedView === 'icons' ? projectIcon : projectCard)));
  counter.textContent = String(items.length).padStart(2, '0');
  return displayed.length;
}
function render() {
  clearHold();
  hideRevealed();
  if (catalogReady) empty.hidden = renderGrid(projects, list, count, search, viewControls, view) !== 0;
  const shown = renderGrid([...localStandalone, ...standaloneProjects], standaloneList, standaloneCount, standaloneSearch, standaloneViewControls, standaloneView);
  standaloneNotice.textContent = standaloneState === 'loading' && !standaloneProjects.length ? 'Discovering GitHub Pages…'
    : standaloneState === 'error' ? (standaloneProjects.length ? 'Showing last saved list. GitHub is unavailable.' : 'GitHub Pages list unavailable.')
    : !shown ? (standaloneProjects.length ? 'No standalone apps match that search.' : 'No standalone GitHub Pages found.') : '';
  standaloneNotice.hidden = !standaloneNotice.textContent;
}
search.addEventListener('input', render);
standaloneSearch.addEventListener('input', render);
fetch('./catalog.json', { cache: 'no-cache' })
  .then(response => { if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json(); })
  .then(data => {
    const all = data.projects.map(project => ({
      ...project,
      date: project.createdAt.slice(2, 10).replaceAll('-', '')
    }));
    localStandalone = all.filter(project => project.standalone);
    projects = all.filter(project => !project.standalone);
    catalogReady = true;
    render();
  })
  .catch(() => {
    count.textContent = '00';
    empty.hidden = false;
    empty.textContent = 'The project catalog could not be loaded.';
    search.disabled = true;
  });
try {
  const saved = JSON.parse(localStorage.getItem(STANDALONE_CACHE_KEY) || 'null');
  if (Array.isArray(saved)) standaloneProjects = saved.map(toStandalone).filter(Boolean);
} catch {}
render();
fetchPagesRepositories(url => fetch(url, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) }))
  .then(repos => {
    standaloneProjects = repos.map(toStandalone).filter(Boolean);
    standaloneState = 'ready';
    try { localStorage.setItem(STANDALONE_CACHE_KEY, JSON.stringify(repos.map(repo => ({
      id: repo.id, name: repo.name, private: repo.private, has_pages: repo.has_pages,
      description: repo.description, created_at: repo.created_at, pushed_at: repo.pushed_at, archived: repo.archived
    })))); } catch {}
    render();
  })
  .catch(error => { console.warn('Standalone Pages discovery failed:', error); standaloneState = 'error'; render(); });

// Install the root gallery as its own PWA; each dated prototype remains independent.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    const root = new URL('../', location.href);
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      const legacy = registrations.find(record =>
        record.scope === root.href && record.active?.scriptURL === new URL('sw.js', root).href);
      if (legacy) await legacy.unregister();
    } catch (error) {
      console.warn('Legacy Testlab worker update:', error);
    }
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(error => {
      console.warn('Testlab offline shell could not be registered:', error);
    });
  });
}

const installButton = document.getElementById('installButton');
let pendingInstall = null;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  pendingInstall = event;
  installButton.hidden = false;
});
installButton.addEventListener('click', async () => {
  if (!pendingInstall) return;
  const install = pendingInstall;
  pendingInstall = null;
  installButton.hidden = true;
  await install.prompt();
});
window.addEventListener('appinstalled', () => {
  pendingInstall = null;
  installButton.hidden = true;
});

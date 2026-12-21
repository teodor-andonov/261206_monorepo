const list = document.getElementById('prototypeList');
const count = document.getElementById('projectCount');
const search = document.getElementById('filterInput');
const empty = document.getElementById('emptyNotice');
let projects = [];
const VIEW_KEY = 'testlab-gallery-view';
const views = ['cards','small','icons','list','table'];
let view = 'cards';
try { const stored = localStorage.getItem(VIEW_KEY); if (views.includes(stored)) view = stored; } catch {}
const viewControls = document.getElementById('viewControls');
function setView(next) {
  if (!views.includes(next)) return;
  view = next;
  try { localStorage.setItem(VIEW_KEY, view); } catch {}
  render();
}
viewControls.addEventListener('click', event => { const button = event.target.closest('button[data-view]'); if (button) setView(button.dataset.view); });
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
  if (restoreFocus) [...list.querySelectorAll('.pin-button')].find(button => button.dataset.folder === folder)?.focus({preventScroll:true});
}
window.addEventListener('storage', event => {
  if (event.key === VIEW_KEY) { view = views.includes(event.newValue) ? event.newValue : 'cards'; render(); return; }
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
const monorepo = 'teodor-andonov/261206_monorepo';
const projectSourceRoot = 'https://github.com/' + monorepo;
function projectHref(project) {
  if (project.external) return project.url;
  if (!project.path || !['launcher', 'static', 'compiled'].includes(project.type)) {
    if (project.docs) {
      const file = [project.folder, ...project.docs.split('/')].map(encodeURIComponent).join('/');
      return projectSourceRoot + '/blob/main/apps/' + file;
    }
    return sourceHref(project);
  }
  const path = '../' + project.path.split('/').map(encodeURIComponent).join('/') + '/';
  const revision = project.deploymentCommit || project.commit;
  return path + (revision ? '?v=' + encodeURIComponent(revision.slice(0, 7)) : '');
}
function sourceHref(project) {
  return project.external
    ? 'https://github.com/' + project.repo
    : projectSourceRoot + '/tree/main/apps/' + encodeURIComponent(project.folder);
}
function setProjectLink(link, project) {
  link.href = projectHref(project);
  if (project.standalone || project.external || !project.path) {
    link.target = '_blank';
    link.rel = 'noopener';
  }
}
const projectTitle = project => [project.appId, project.title].filter(Boolean).join(' · ');
function sourceLink(project) {
  const link = document.createElement('a');
  link.className = 'source-link';
  link.href = sourceHref(project);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = project.external ? 'Open GitHub repository' : 'Open project folder on GitHub';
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
  setProjectLink(card, project);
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
  const title = document.createElement('h3'); title.textContent = projectTitle(project);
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
  setProjectLink(card, project);
  card.title = projectTitle(project);
  card.setAttribute('aria-label', card.title);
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
  for (const label of ['App','Group','PWA','Repo','Category','Created','Updated','Version','Status','Source','Pin']) {
    const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; head.append(th);
  }
  const body = table.createTBody();
  for (const project of items) {
    const row = body.insertRow();
    const titleCell = row.insertCell();
    const link = document.createElement('a');
    setProjectLink(link, project);
    link.className = 'table-app'; link.append(iconElement(project), document.createTextNode(projectTitle(project)));
    titleCell.append(link);
    for (const value of [project.group, project.pwa, project.repo, project.category, timestampLabel(project.createdAt), timestampLabel(project.updatedAt), project.version ? 'v'+project.version : '—', project.status]) {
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
  if (!link || !list.contains(link)) return;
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
list.addEventListener('contextmenu', event => {
  const link = event.target.closest('.project-card, .table-app');
  if (link && (hold?.link === link || suppressLink === link || event.pointerType === 'touch' || event.pointerType === 'pen')) {
    event.preventDefault();
    revealPin(link);
    clearHold();
  }
});
list.addEventListener('click', event => {
  const link = event.target.closest('.project-card, .table-app');
  if (link && suppressLink === link) {
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressLink = null;
  }
}, true);
document.addEventListener('keydown', event => { if (event.key === 'Escape') hideRevealed(); });

const sortBy = document.getElementById('sortBy');
const sortOrder = document.getElementById('sortOrder');
const groupBy = document.getElementById('groupBy');
const filters = [...document.querySelectorAll('[data-filter]')];
const settings = [...filters, sortBy, sortOrder, groupBy];
const settingsKey = 'testlab-gallery-settings';
const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

function fillFilters() {
  for (const select of filters) {
    const values = [...new Set(projects.map(project => project[select.dataset.filter]))].sort(compare);
    for (const value of values) select.add(new Option(value, value));
  }
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) || '{}');
    for (const control of settings) {
      const value = saved[control.id || control.dataset.filter];
      if ([...control.options].some(option => option.value === value)) control.value = value;
    }
  } catch {}
}

function projectGrid(items) {
  const grid = document.createElement('div');
  grid.className = 'project-grid';
  grid.dataset.view = view;
  if (view === 'table') grid.append(projectTable(items));
  else grid.append(...items.map(view === 'icons' ? projectIcon : projectCard));
  return grid;
}

function render() {
  clearHold();
  hideRevealed();
  const needle = search.value.trim().toLocaleLowerCase();
  const displayed = projects.filter(project =>
    filters.every(({ value, dataset }) => !value || project[dataset.filter] === value)
    && [project.appId, project.title, project.description, project.repo, project.folder, project.category,
      project.status, project.group, project.pwa, ...(project.tags || [])]
      .some(value => String(value || '').toLocaleLowerCase().includes(needle))
  );
  const order = sortOrder.value === 'asc' ? 1 : -1;
  const sortProperty = sortBy.value;
  displayed.sort((a, b) => Number(pinned.has(pinId(b))) - Number(pinned.has(pinId(a)))
    || order * compare(a[sortProperty] || '', b[sortProperty] || '')
    || compare(a.folder, b.folder));

  const groups = new Map();
  if (groupBy.value) {
    for (const project of displayed) {
      const key = project[groupBy.value];
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(project);
    }
  }

  list.replaceChildren();
  if (groups.size) {
    for (const key of [...groups.keys()].sort(compare)) {
      const section = document.createElement('section');
      section.className = 'gallery-group';
      const heading = document.createElement('h3');
      heading.textContent = key;
      section.append(heading, projectGrid(groups.get(key)));
      list.append(section);
    }
  } else if (displayed.length) {
    list.append(projectGrid(displayed));
  }
  for (const button of viewControls.querySelectorAll('button[data-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  }
  count.textContent = String(displayed.length).padStart(2, '0');
  empty.hidden = displayed.length !== 0;
}

settings.forEach(control => control.addEventListener('change', () => {
  try {
    const values = Object.fromEntries(settings.map(item => [item.id || item.dataset.filter, item.value]));
    localStorage.setItem(settingsKey, JSON.stringify(values));
  } catch {}
  render();
}));
search.addEventListener('input', render);

fetch('./catalog.json', { cache: 'no-cache' })
  .then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then(data => {
    projects = [...data.projects, ...(data.externalApps || [])]
      .filter(project => project.archived !== true && project.status?.toLowerCase() !== 'archived')
      .map(project => ({
        ...project,
        repo: project.repo || monorepo,
        group: project.group || 'Ungrouped',
        pwa: (project.pwa ?? (project.standalone || project.type === 'launcher')) ? 'Standalone' : 'Browser',
        date: project.createdAt?.slice(2, 10).replaceAll('-', '') || '',
      }));
    fillFilters();
    render();
  })
  .catch(() => {
    count.textContent = '00';
    empty.hidden = false;
    empty.textContent = 'The app catalog could not be loaded.';
    search.disabled = true;
  });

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

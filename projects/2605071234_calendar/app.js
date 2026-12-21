const app = document.getElementById('app');
const template = document.getElementById('event-chip-template');
const STORAGE_KEY = 'testlab-calendar.state.v1';

const state = {
  year: new Date().getFullYear(),
  folderHandle: null,
  events: [],
  customCss: '',
  customCssName: '',
  customCssFileHandle: null,
  editingEventId: null,
  modalEventId: null,
  actionSheetOpen: false,
  settingsOpen: false,
};

const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const quarters = ['Q1','Q2','Q3','Q4'];
const DB_NAME = 'testlab-calendar-db';
const DB_VERSION = 1;
const DB_STORE = 'handles';

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function cloneDate(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfWeek(date) {
  const d = cloneDate(date);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1);
  return d;
}

function endOfWeek(date) {
  const d = startOfWeek(date);
  d.setDate(d.getDate() + 6);
  return d;
}

function weekRangeForThursday(thursday) {
  const start = startOfWeek(thursday);
  const end = endOfWeek(thursday);
  return {
    start,
    end,
    key: `${dateKey(start)}/${dateKey(end)}`,
    label: `${String(start.getDate()).padStart(2, '0')}`,
    week: weekOfYear(thursday),
  };
}

function parseDateToken(token) {
  const [datePart, timePart] = token.trim().split(' ');
  const [y, m, d] = datePart.split('-').map(Number);
  let hh = 0, mm = 0;
  if (timePart) {
    hh = Number(timePart.slice(0, 2));
    mm = Number(timePart.slice(2, 4));
  }
  return new Date(y, m - 1, d, hh, mm);
}

function formatFrontmatter(event) {
  const dates = event.dates.map(d => `  - ${d}`).join('\n');
  const title = event.title.replace(/"/g, '\\"');
  return `---\ntitle: "${title}"\ndates:\n${dates}\n---\n${event.body.trim()}\n`;
}

function serializeEvent(event) {
  return formatFrontmatter(event);
}

function parseMarkdown(raw, fallbackName = 'Untitled') {
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!fm) return null;
  const yaml = fm[1];
  const body = fm[2].trim();
  const title = (yaml.match(/^title:\s*"?(.+?)"?$/m) || [])[1] || fallbackName;
  const datesBlock = yaml.match(/^dates:\n([\s\S]*)$/m);
  const dates = datesBlock
    ? [...datesBlock[1].matchAll(/-\s*(.+)/g)].map(m => m[1].trim())
    : [];
  return { title, dates, body };
}

function rangeToDates(range) {
  const [start, end] = range.split('/');
  const out = [];
  let cursor = new Date(start);
  const limit = new Date(end);
  while (cursor <= limit) {
    out.push(isoDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

function expandDates(dates) {
  return dates.flatMap(d => d.includes('/') ? rangeToDates(d) : [d.slice(0, 10)]);
}

function expandWeekDates(weekKey) {
  const { start, end } = parseWeekEntry(weekKey);
  const out = [];
  let cursor = cloneDate(start);
  while (cursor <= end) {
    out.push(dateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

function normalizeDateEntry(entry) {
  if (entry.includes('/')) return entry;
  if (entry.length === 10) return entry;
  return entry.slice(0, 10);
}

function parseWeekEntry(entry) {
  if (!entry.includes('/')) {
    const d = new Date(entry);
    return { start: d, end: d };
  }
  const [start, end] = entry.split('/');
  return { start: new Date(start), end: new Date(end) };
}

function weekRangeContains(range, date) {
  const t = date.getTime();
  return range.start.getTime() <= t && t <= range.end.getTime();
}

function monthThursdays(year, monthIndex) {
  const thursdays = [];
  const cursor = new Date(year, monthIndex, 1);
  while (cursor.getMonth() === monthIndex) {
    if (cursor.getDay() === 4) thursdays.push(cloneDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return thursdays;
}

function weekEntriesForMonth(monthIndex) {
  return monthThursdays(state.year, monthIndex).map(weekRangeForThursday);
}

async function writeEventFile(event) {
  if (!state.folderHandle) return;
  const fileHandle = await state.folderHandle.getFileHandle(event.fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(serializeEvent(event));
  await writable.close();
}

function weekOfYear(date) {
  const start = startOfWeek(new Date(date.getFullYear(), 0, 4));
  const diff = Math.round((startOfWeek(date) - start) / 86400000);
  return `W${String(Math.floor(diff / 7) + 1).padStart(2, '0')}`;
}

function buildYearGrid() {
  const rows = [];
  for (let month = 0; month < 12; month++) {
    const weeks = weekEntriesForMonth(month);
    while (weeks.length < 5) weeks.push(null);
    rows.push(weeks.slice(0, 5));
  }
  return rows;
}

function loadPersistedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      state.year = data.year || state.year;
      state.events = data.events || [];
      state.customCss = data.customCss || '';
      state.customCssName = data.customCssName || '';
    }
  } catch {}
}

function persistState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    year: state.year,
    events: state.events,
    customCss: state.customCss,
    customCssName: state.customCssName,
  }));
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveHandle(key, handle) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(handle, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadHandle(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readonly');
    const req = tx.objectStore(DB_STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function loadCustomCssText(text, name = 'custom.css') {
  state.customCss = text || '';
  state.customCssName = name;
  persistState();
  render();
}

async function loadCustomCssFromFile(fileHandle) {
  const file = await fileHandle.getFile();
  await loadCustomCssText(await file.text(), file.name || 'custom.css');
  state.customCssFileHandle = fileHandle;
  await saveHandle('customCssFileHandle', fileHandle).catch(() => {});
}

async function loadFolderEvents(folderHandle) {
  const events = [];
  let customCss = '';
  for await (const [name, handle] of folderHandle.entries()) {
    if (handle.kind === 'file' && name === 'custom.css') {
      const file = await handle.getFile();
      customCss = await file.text();
      continue;
    }
    if (handle.kind !== 'file' || !name.endsWith('.md')) continue;
    const file = await handle.getFile();
    const raw = await file.text();
    const parsed = parseMarkdown(raw, name.replace(/\.md$/, ''));
    if (parsed) {
      events.push({
        id: crypto.randomUUID(),
        fileName: name,
        ...parsed,
      });
    }
  }
  state.events = events;
  state.customCss = customCss;
  state.customCssName = customCss ? 'custom.css' : '';
  state.folderHandle = folderHandle;
  persistState();
  render();
}

function eventTitle(event) {
  return event.title || 'Untitled';
}

function eventsForCell(date) {
  const key = isoDate(date);
  return state.events.filter(event => expandDates(event.dates).includes(key));
}

function renderEventChip(event, cell) {
  const tpl = template.content.firstElementChild.cloneNode(true);
  tpl.textContent = eventTitle(event);
  tpl.dataset.eventId = event.id;
  tpl.classList.toggle('editing', state.editingEventId === event.id);
  tpl.classList.toggle('selected', state.modalEventId === event.id);
  const left = 8;
  const width = Math.max(60, cell.clientWidth - 24);
  tpl.style.left = `${left}px`;
  tpl.style.top = `8px`;
  tpl.style.width = `${width}px`;
  tpl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    state.editingEventId = state.editingEventId === event.id ? null : event.id;
    render();
  });
  tpl.addEventListener('auxclick', (e) => {
    if (e.button === 1) {
      e.preventDefault();
      openModal(event.id);
    }
  });
  tpl.addEventListener('click', () => {});
  return tpl;
}

function showActionSheet(show) {
  state.actionSheetOpen = show;
  const sheet = document.querySelector('.action-sheet');
  if (sheet) sheet.classList.toggle('open', show);
}

function openModal(eventId) {
  state.modalEventId = eventId;
  const event = state.events.find(e => e.id === eventId);
  const textarea = document.querySelector('#markdown-editor');
  textarea.value = event ? formatFrontmatter(event) : '';
  document.querySelector('.event-modal-backdrop').classList.add('open');
}

function closeModal() {
  state.modalEventId = null;
  document.querySelector('.event-modal-backdrop').classList.remove('open');
}

function saveModal() {
  const event = state.events.find(e => e.id === state.modalEventId);
  if (!event) return;
  const parsed = parseMarkdown(document.querySelector('#markdown-editor').value, event.fileName);
  if (parsed) Object.assign(event, parsed);
  persistState();
  writeEventFile(event).catch(() => {});
  closeModal();
  render();
}

function toggleDateInEdit(date) {
  const event = state.events.find(e => e.id === state.editingEventId);
  if (!event) return;
  const rangeKey = date;
  const existing = event.dates.map(normalizeDateEntry);
  if (existing.includes(rangeKey)) {
    event.dates = event.dates.filter(d => normalizeDateEntry(d) !== rangeKey);
  } else {
    event.dates = [...event.dates, rangeKey];
  }
  persistState();
  writeEventFile(event).catch(() => {});
  render();
}

function createEventForDate(date) {
  const title = prompt('Event title', 'New event');
  if (!title) return;
  const week = weekRangeForThursday(date);
  state.events.unshift({
    id: crypto.randomUUID(),
    fileName: `${dateKey(date)}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
    title,
    dates: [week.key],
    body: '',
  });
  persistState();
  writeEventFile(state.events[0]).catch(() => {});
  render();
}

function renderTopbar() {
  return `
    <div class="topbar">
      <button class="icon-btn" id="menu-btn" aria-label="Actions">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="M6 7h12M6 12h12M6 17h12" />
        </svg>
      </button>
      <div class="year-label">${state.year}</div>
    </div>
    <div class="action-sheet ${state.actionSheetOpen ? 'open' : ''}">
      <button id="prev-year">Previous year</button>
      <button id="next-year">Next year</button>
      <button id="settings-btn">Settings</button>
      <button id="connect-folder">Open folder</button>
      <button id="load-custom-css">Load custom.css</button>
      <button id="reload-custom-css">Reload custom.css</button>
      <button id="new-event">New event</button>
      <button id="reset-data">Reset local data</button>
    </div>
  `;
}

function renderCalendar() {
  const rows = buildYearGrid();
  const quarterSpans = [1, 4, 7, 10];
  const monthLabels = rows.map((_, i) => months[i]);
  let html = '<div class="calendar">';
  quarterSpans.forEach((startMonth, idx) => {
    html += `<div class="quarter" style="grid-row:${startMonth}/span 3">${quarters[idx]}</div>`;
  });
  rows.forEach((row, rowIndex) => {
    html += `<div class="month" style="grid-row:${rowIndex + 1}">${monthLabels[rowIndex]}</div>`;
    row.forEach((week, colIndex) => {
      const baseCol = colIndex + 3;
      const isBlank = !week;
      const label = !isBlank ? String(week.start.getDate()).padStart(2, '0') : '';
      const weekLabel = !isBlank ? week.week : '';
      const cellClass = isBlank ? 'cell blank' : 'cell';
      const range = isBlank ? '' : week.key;
      html += `
      <div class="${cellClass} ${state.editingEventId ? 'is-editing' : ''}" data-date="${range ? dateKey(week.start) : ''}" data-range="${range}" style="grid-column:${baseCol};grid-row:${rowIndex + 1}">
          <div class="cell-title" data-title="${range ? dateKey(week.start) : ''}">
            <span class="day">${label}</span>
            <span class="week">${weekLabel}</span>
            <span class="day" style="color:transparent">.</span>
          </div>
          <div class="cell-events"></div>
        </div>
      `;
    });
  });
  html += '</div>';
  return html;
}

function render() {
  let customStyle = document.getElementById('custom-css');
  if (!customStyle) {
    customStyle = document.createElement('style');
    customStyle.id = 'custom-css';
    document.head.appendChild(customStyle);
  }
  customStyle.textContent = state.customCss ? `${state.customCss}\n/* loaded: ${state.customCssName || 'custom.css'} */` : '';

  app.innerHTML = `
    <div class="shell">
      ${renderTopbar()}
      ${renderCalendar()}
    </div>
    <div class="event-modal-backdrop ${state.modalEventId ? 'open' : ''}">
      <div class="event-modal">
        <header>
          <div>Markdown Event</div>
          <div class="hint">Edit frontmatter and body directly.</div>
        </header>
        <textarea id="markdown-editor"></textarea>
        <footer class="modal-actions">
          <button class="secondary" id="close-modal">Cancel</button>
          <button id="save-modal">Save</button>
        </footer>
      </div>
    </div>
    <div class="settings-backdrop ${state.settingsOpen ? 'open' : ''}">
      <div class="settings-panel">
        <header>
          <div>Settings</div>
          <div class="hint">Persisted between sessions in the browser.</div>
        </header>
        <div class="settings-body">
          <button id="settings-link-folder">Link local folder</button>
          <button id="settings-link-css">Link custom.css</button>
          <button id="settings-reload-css">Reload custom.css</button>
          <button id="settings-forget-links">Forget linked files</button>
        </div>
        <footer class="modal-actions">
          <button class="secondary" id="settings-close">Close</button>
        </footer>
      </div>
    </div>
  `;

  document.querySelectorAll('.cell').forEach(cell => {
    const range = cell.dataset.range;
    if (!range) return;
    const week = parseWeekEntry(range);
    cell.addEventListener('click', (e) => {
      if (e.target.closest('.cell-title')) return;
      if (state.editingEventId) {
        toggleDateInEdit(range);
      } else {
        createEventForDate(week.start);
      }
    });
    cell.querySelector('.cell-title').addEventListener('click', () => {
      console.log('Week view hook:', range);
    });
  });

  const rowsByMonth = buildYearGrid();
  rowsByMonth.forEach((row, monthIndex) => {
    const rowEvents = state.events.filter(event => {
      const dates = new Set(expandDates(event.dates));
      return row.some(week => {
        if (!week) return false;
        const days = expandWeekDates(week.key);
        return days.some(day => dates.has(day));
      });
    });
    rowEvents.forEach((event) => {
      const eventDates = new Set(expandDates(event.dates));
      row.forEach((week, idx) => {
        if (!week) return;
        const weekDays = expandWeekDates(week.key);
        const intersects = weekDays.some(day => eventDates.has(day));
        if (!intersects) return;
        const prevWeek = idx > 0 ? row[idx - 1] : null;
        if (prevWeek && expandWeekDates(prevWeek.key).some(day => eventDates.has(day))) return;
        const startCell = document.querySelector(`.cell[data-range="${week.key}"]`);
        const eventContainer = startCell?.querySelector('.cell-events');
        if (eventContainer) eventContainer.appendChild(renderEventChip(event, startCell));
      });
    });
  });

  const menuBtn = document.querySelector('#menu-btn');
  const sheet = document.querySelector('.action-sheet');
  menuBtn?.addEventListener('click', () => showActionSheet(!state.actionSheetOpen));
  document.querySelector('#settings-btn')?.addEventListener('click', () => {
    state.settingsOpen = true;
    showActionSheet(false);
    render();
  });
  document.querySelector('#prev-year')?.addEventListener('click', () => {
    state.year -= 1;
    persistState();
    render();
  });
  document.querySelector('#next-year')?.addEventListener('click', () => {
    state.year += 1;
    persistState();
    render();
  });
  document.querySelector('#connect-folder')?.addEventListener('click', async () => {
    showActionSheet(false);
    if ('showDirectoryPicker' in window) {
      if (location.protocol === 'file:') {
        alert('Folder access is more reliable from http://localhost. File mode still works for local state, but folder sync may be blocked by the browser.');
        return;
      }
      const folder = await window.showDirectoryPicker();
      state.folderHandle = folder;
      await loadFolderEvents(folder);
    } else {
      alert('Folder access is not supported in this browser.');
    }
  });
  document.querySelector('#load-custom-css')?.addEventListener('click', async () => {
    showActionSheet(false);
    if (!('showOpenFilePicker' in window)) {
      alert('Your browser does not support selecting a custom CSS file directly.');
      return;
    }
    const [fileHandle] = await window.showOpenFilePicker({
      multiple: false,
      types: [{ description: 'CSS files', accept: { 'text/css': ['.css'] } }],
    });
    await loadCustomCssFromFile(fileHandle);
  });
  document.querySelector('#reload-custom-css')?.addEventListener('click', async () => {
    showActionSheet(false);
    if (state.folderHandle) {
      await loadFolderEvents(state.folderHandle);
      return;
    }
    alert('No connected folder to reload from. Use Load custom.css first or open a folder that contains custom.css.');
  });
  document.querySelector('#new-event')?.addEventListener('click', () => {
    showActionSheet(false);
    createEventForDate(new Date());
  });
  document.querySelector('#reset-data')?.addEventListener('click', () => {
    showActionSheet(false);
    localStorage.removeItem(STORAGE_KEY);
    state.events = [];
    state.customCss = '';
    state.customCssName = '';
    state.editingEventId = null;
    render();
  });
  document.querySelector('#settings-link-folder')?.addEventListener('click', async () => {
    state.settingsOpen = false;
    render();
    if (!('showDirectoryPicker' in window)) return alert('Folder access is not supported in this browser.');
    const folder = await window.showDirectoryPicker();
    await saveHandle('folderHandle', folder).catch(() => {});
    await loadFolderEvents(folder);
    persistState();
  });
  document.querySelector('#settings-link-css')?.addEventListener('click', async () => {
    state.settingsOpen = false;
    render();
    if (!('showOpenFilePicker' in window)) return alert('File picking is not supported in this browser.');
    const [fileHandle] = await window.showOpenFilePicker({
      multiple: false,
      types: [{ description: 'CSS files', accept: { 'text/css': ['.css'] } }],
    });
    await loadCustomCssFromFile(fileHandle);
  });
  document.querySelector('#settings-reload-css')?.addEventListener('click', async () => {
    state.settingsOpen = false;
    render();
    if (state.customCssFileHandle) {
      await loadCustomCssFromFile(state.customCssFileHandle);
    } else if (state.folderHandle) {
      await loadFolderEvents(state.folderHandle);
    } else {
      alert('No linked CSS file or folder yet.');
    }
  });
  document.querySelector('#settings-forget-links')?.addEventListener('click', async () => {
    state.settingsOpen = false;
    state.folderHandle = null;
    state.customCssFileHandle = null;
    state.customCss = '';
    state.customCssName = '';
    localStorage.removeItem(STORAGE_KEY);
    render();
  });
  document.querySelector('#settings-close')?.addEventListener('click', () => {
    state.settingsOpen = false;
    render();
  });
  document.querySelector('#save-modal')?.addEventListener('click', saveModal);
  document.querySelector('#close-modal')?.addEventListener('click', closeModal);
  document.querySelector('.event-modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.classList.contains('event-modal-backdrop')) closeModal();
  });
}

loadPersistedState();
Promise.resolve().then(async () => {
  try {
    const savedFolder = await loadHandle('folderHandle');
    if (savedFolder) {
      state.folderHandle = savedFolder;
      await loadFolderEvents(savedFolder);
    }
  } catch {}
  try {
    const savedCss = await loadHandle('customCssFileHandle');
    if (savedCss) {
      state.customCssFileHandle = savedCss;
      await loadCustomCssFromFile(savedCss);
    }
  } catch {}
  render();
});

if (location.protocol !== 'file:' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('./sw.js', import.meta.url)).catch(() => {});
}

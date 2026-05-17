// apps/xdeck/board.js
import { getColumns, setColumns, getSettings } from './state.js';
import { createColumn } from './column.js';
import { gradFor, escHtml, escAttr } from './utils.js';

const ICONS = {
  refresh:  `<svg width="11" height="11" viewBox="0 0 16 16" fill="none"><path d="M3.5 8a4.5 4.5 0 0 1 7.7-3.2L13 6.5M12.5 8a4.5 4.5 0 0 1-7.7 3.2L3 9.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M13 3.5V6.5H10M3 11.5V8.5H6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  plus:     `<svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  close:    `<svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  trash:    `<svg viewBox="0 0 16 16" fill="none"><path d="M3 4h10M6 4V2.5h4V4M5 4l.7 9a1 1 0 0 0 1 .9h2.6a1 1 0 0 0 1-.9L11 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  key:      `<svg width="28" height="28" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="13" r="4" stroke="currentColor" stroke-width="2"/><path d="M12 11l8-8m-3 3l3 3m-6 0l3 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

function randomUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

// Module state (reset on every render())
let _colHandles    = {};
let _container     = null;
let _boardLoadedAt = null;
let _lastSettings  = null;
let _refreshTimer  = null;
let _displayTimer  = null;
let _escHandler    = null;

export async function render(container) {
  _container = container;
  _boardLoadedAt = Date.now();
  _teardown(container);

  const [columns, settings] = await Promise.all([getColumns(), getSettings()]);
  _lastSettings = settings;

  const toolbar = _buildToolbar(columns);
  const area    = document.createElement('div');
  area.className = 'xd-board-area';
  const scroll  = document.createElement('div');
  scroll.className = 'xd-scroll';
  area.appendChild(scroll);

  container.appendChild(toolbar);
  container.appendChild(area);

  if (!settings.rapidApiKey) {
    scroll.appendChild(_buildSplash());
    return;
  }

  for (const col of columns) {
    _mountColumn(col, settings, scroll, /* append */ true);
  }
  scroll.appendChild(_buildAddSlot());

  _updateNextRefreshDisplay();
  _scheduleNextRefresh();
}

// ─────────────────────────────────────────────────────────
// Toolbar
// ─────────────────────────────────────────────────────────
function _buildToolbar(columns) {
  const bar = document.createElement('div');
  bar.className = 'xd-toolbar';

  const title = document.createElement('div');
  title.className = 'xd-toolbar-title';
  title.innerHTML = `Feed <span class="xd-toolbar-count" id="xd-col-count">${columns.length} ${columns.length === 1 ? 'column' : 'columns'}</span>`;
  bar.appendChild(title);

  const right = document.createElement('div');
  right.className = 'xd-toolbar-right';

  const status = document.createElement('div');
  status.className = 'xd-toolbar-status';
  status.innerHTML = `<span class="xd-pulse"></span><span class="xd-next-refresh">—</span>`;
  right.appendChild(status);

  const refreshAll = document.createElement('button');
  refreshAll.className = 'vs-btn vs-btn-soft vs-btn-sm';
  refreshAll.innerHTML = `${ICONS.refresh}<span>Refresh all</span>`;
  refreshAll.addEventListener('click', async () => {
    const s = await getSettings();
    Object.keys(_colHandles).forEach(colId => _doRefresh(colId, s, true));
  });
  right.appendChild(refreshAll);

  bar.appendChild(right);
  return bar;
}

function _updateColCount() {
  const el = _container?.querySelector('#xd-col-count');
  if (!el) return;
  const n = Object.keys(_colHandles).length;
  el.textContent = `${n} ${n === 1 ? 'column' : 'columns'}`;
}

// ─────────────────────────────────────────────────────────
// Column mounting + reorder + refresh
// ─────────────────────────────────────────────────────────
function _mountColumn(col, settings, scroll, append) {
  const div = document.createElement('div');
  if (append) {
    scroll.appendChild(div);
  } else {
    const addSlot = scroll.querySelector('.xd-col-add');
    if (addSlot) scroll.insertBefore(div, addSlot);
    else scroll.appendChild(div);
  }

  const handle = createColumn(div, col, settings);
  _colHandles[col.id] = { div, refresh: handle.refresh, lastRefreshed: Date.now() };

  div.addEventListener('xd:refresh',   async () => _doRefresh(col.id, await getSettings(), true));
  div.addEventListener('xd:edit-col',  () => openEditPanel(col.id));
  div.addEventListener('xd:delete-col', () => _confirmDeleteFromMenu(col.id));
  div.addEventListener('xd:move-left',  () => _moveColumn(col.id, -1));
  div.addEventListener('xd:move-right', () => _moveColumn(col.id,  1));
  div.addEventListener('xd:drop-on',    e => _reorderByDrop(e.detail.fromId, col.id));
}

async function _reorderByDrop(fromId, toId) {
  if (fromId === toId) return;
  const cols = await getColumns();
  const fromIdx = cols.findIndex(c => c.id === fromId);
  const toIdx   = cols.findIndex(c => c.id === toId);
  if (fromIdx < 0 || toIdx < 0) return;
  const [moved] = cols.splice(fromIdx, 1);
  cols.splice(toIdx, 0, moved);
  await setColumns(cols);
  _reorderDOM(cols);
}

async function _moveColumn(colId, dir) {
  const cols = await getColumns();
  const idx  = cols.findIndex(c => c.id === colId);
  const to   = idx + dir;
  if (to < 0 || to >= cols.length) return;
  [cols[idx], cols[to]] = [cols[to], cols[idx]];
  await setColumns(cols);
  _reorderDOM(cols);
}

function _reorderDOM(cols) {
  const scroll = _container?.querySelector('.xd-scroll');
  if (!scroll) return;
  const addSlot = scroll.querySelector('.xd-col-add');
  const orderedDivs = cols.map(c => _colHandles[c.id]?.div).filter(Boolean);
  orderedDivs.forEach(d => scroll.insertBefore(d, addSlot));
}

function _doRefresh(colId, settings, force = false) {
  const handle = _colHandles[colId];
  if (!handle) return;
  const intervalMs = (Number(settings.refreshIntervalMinutes) || 60) * 60 * 1000;
  if (!force && handle.lastRefreshed && Date.now() - handle.lastRefreshed < intervalMs) return;
  handle.lastRefreshed = Date.now();
  _boardLoadedAt = Date.now();
  _lastSettings = settings;
  _updateNextRefreshDisplay();
  _scheduleNextRefresh();
  handle.refresh(settings);
}

function _scheduleNextRefresh() {
  if (_refreshTimer) { clearTimeout(_refreshTimer); _refreshTimer = null; }
  if (_displayTimer) { clearTimeout(_displayTimer); _displayTimer = null; }
  if (!_lastSettings) return;
  const intervalMs = (Number(_lastSettings.refreshIntervalMinutes) || 60) * 60 * 1000;
  const elapsed = _boardLoadedAt ? Date.now() - _boardLoadedAt : 0;
  const delay = Math.max(10_000, intervalMs - elapsed);
  _refreshTimer = setTimeout(async () => {
    _refreshTimer = null;
    const s = await getSettings();
    _lastSettings = s;
    Object.keys(_colHandles).forEach(colId => _doRefresh(colId, s, false));
    _scheduleNextRefresh();
  }, delay);
  _scheduleDisplayTick();
}

function _scheduleDisplayTick() {
  if (_displayTimer) clearTimeout(_displayTimer);
  _displayTimer = setTimeout(() => {
    _displayTimer = null;
    _updateNextRefreshDisplay();
    _scheduleDisplayTick();
  }, 30_000);
}

function _updateNextRefreshDisplay() {
  const el = _container?.querySelector('.xd-next-refresh');
  if (!el || !_lastSettings || !_boardLoadedAt) return;
  const intervalMs = (Number(_lastSettings.refreshIntervalMinutes) || 60) * 60 * 1000;
  const minsLeft = Math.round((_boardLoadedAt + intervalMs - Date.now()) / 60_000);
  el.textContent = minsLeft <= 0 ? 'Refreshing…' : `Next refresh in ${minsLeft}m`;
}

// ─────────────────────────────────────────────────────────
// Splash / add-slot
// ─────────────────────────────────────────────────────────
function _buildSplash() {
  const splash = document.createElement('div');
  splash.className = 'xd-splash';
  splash.innerHTML = `
    <div class="xd-splash-icon">${ICONS.key}</div>
    <h2 class="xd-splash-title">Connect your RapidAPI key</h2>
    <p class="xd-splash-sub">XDeck needs an API key to fetch your timeline. <strong>Add one in Settings</strong> to get started — it takes about a minute.</p>
    <div class="xd-splash-cta">
    </div>
  `;
  return splash;
}

function _buildAddSlot() {
  const slot = document.createElement('div');
  slot.className = 'xd-col-add';
  slot.title = 'Add column';
  slot.innerHTML = `
    <div class="xd-col-add-icon">${ICONS.plus}</div>
    <div>Add column</div>
    <div class="xd-col-add-sub">Track new accounts or a list</div>
  `;
  slot.addEventListener('click', () => openAddPanel());
  return slot;
}

// ─────────────────────────────────────────────────────────
// Edit / Add panel
// ─────────────────────────────────────────────────────────
async function openEditPanel(colId) {
  const cols = await getColumns();
  const col  = cols.find(c => c.id === colId);
  if (!col) return;
  _openPanel({ mode: 'edit', col });
}

function openAddPanel() {
  _openPanel({ mode: 'add', col: { id: null, name: '', accounts: [] } });
}

function _openPanel({ mode, col }) {
  const area = _container?.querySelector('.xd-board-area');
  if (!area) return;

  // Close any existing panel
  area.querySelector('.xd-edit-panel')?.remove();
  if (_escHandler) { document.removeEventListener('keydown', _escHandler); _escHandler = null; }

  // Highlight column being edited
  document.querySelectorAll('.xd-column.xd-editing').forEach(el => el.classList.remove('xd-editing'));
  if (mode === 'edit') {
    _colHandles[col.id]?.div?.classList.add('xd-editing');
  }

  const panel = document.createElement('div');
  panel.className = 'xd-edit-panel';

  // Staged form state — committed on Save
  const staged = { name: col.name, accounts: [...col.accounts] };

  const renderPanel = () => {
    const chipsHtml = staged.accounts.map(h => {
      const [from, to] = gradFor(h);
      const init = escHtml((h[0] || '?').toUpperCase());
      return `<div class="xd-ep-chip">
        <span class="xd-ep-chip-avatar" style="--xd-grad-from:${from};--xd-grad-to:${to}">${init}</span>
        @${escHtml(h)}
        <button class="xd-ep-chip-remove" data-handle="${escAttr(h)}" title="Remove">
          <svg width="10" height="10" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        </button>
      </div>`;
    }).join('');

    const titleText = mode === 'add'
      ? (staged.name.trim() || 'New column')
      : (staged.name.trim() || 'Untitled');
    const kicker = mode === 'add' ? 'New column' : 'Editing column';

    panel.innerHTML = `
      <div class="xd-ep-header">
        <div class="xd-ep-title">
          <span class="xd-ep-title-kicker">${kicker}</span>
          <h2>${escHtml(titleText)}</h2>
        </div>
        <button class="xd-icon-btn" id="xd-ep-close" title="Close (Esc)">${ICONS.close}</button>
      </div>

      <div class="xd-ep-body">
        <div class="xd-ep-section">
          <div class="xd-ep-label">Name</div>
          <input class="xd-ep-input" type="text" id="xd-ep-name" value="${escAttr(staged.name)}" placeholder="Column name" />
          <div class="xd-ep-hint">Shown in the column header.</div>
        </div>

        <div class="xd-ep-section">
          <div class="xd-ep-label">
            <span>Accounts</span>
            <span class="xd-ep-label-count">${staged.accounts.length}</span>
          </div>
          ${staged.accounts.length ? `<div class="xd-ep-chips">${chipsHtml}</div>` : ''}
          <div class="xd-ep-add-wrap">
            <span class="xd-ep-add-prefix">@</span>
            <input class="xd-ep-add-input" type="text" id="xd-ep-handle" placeholder="add handle…" autocomplete="off" />
          </div>
          <div class="xd-ep-hint">Press <kbd>Enter</kbd> or comma to add. Paste multiple handles at once.</div>
        </div>
      </div>

      <div class="xd-ep-footer">
        ${mode === 'edit' ? `
          <button class="xd-ep-delete" id="xd-ep-delete" title="Delete column">
            ${ICONS.trash}<span>Delete column</span>
          </button>` : ''}
        <div class="xd-ep-footer-spacer"></div>
        <button class="vs-btn vs-btn-soft vs-btn-sm" id="xd-ep-cancel">Cancel</button>
        <button class="vs-btn vs-btn-primary vs-btn-sm" id="xd-ep-save">Save</button>
      </div>
    `;

    // Wire events
    panel.querySelector('#xd-ep-close').addEventListener('click', closePanel);
    panel.querySelector('#xd-ep-cancel').addEventListener('click', closePanel);

    const nameInput = panel.querySelector('#xd-ep-name');
    nameInput.addEventListener('input', e => {
      staged.name = e.target.value;
      panel.querySelector('.xd-ep-title h2').textContent = staged.name.trim() || (mode === 'add' ? 'New column' : 'Untitled');
    });

    panel.querySelectorAll('.xd-ep-chip-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        staged.accounts = staged.accounts.filter(h => h !== btn.dataset.handle);
        renderPanel();
      });
    });

    const handleInput = panel.querySelector('#xd-ep-handle');
    const tryAddFrom = (raw) => {
      // Split on commas / whitespace, normalize, dedupe.
      const tokens = String(raw || '')
        .split(/[\s,]+/)
        .map(t => t.replace(/^@/, '').toLowerCase().trim())
        .filter(Boolean);
      let added = false;
      for (const t of tokens) {
        if (!staged.accounts.includes(t)) { staged.accounts.push(t); added = true; }
      }
      if (added) { renderPanel(); panel.querySelector('#xd-ep-handle')?.focus(); }
    };
    handleInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        tryAddFrom(handleInput.value);
        handleInput.value = '';
      }
    });
    handleInput.addEventListener('paste', e => {
      const text = (e.clipboardData || window.clipboardData)?.getData('text');
      if (text && /[\s,]/.test(text)) {
        e.preventDefault();
        tryAddFrom(text);
        handleInput.value = '';
      }
    });
    handleInput.addEventListener('blur', () => {
      // Capture trailing typed handle on Save-click (blur happens first).
      if (handleInput.value.trim()) {
        tryAddFrom(handleInput.value);
        handleInput.value = '';
      }
    });

    panel.querySelector('#xd-ep-save').addEventListener('click', () => _save());
    if (mode === 'edit') {
      panel.querySelector('#xd-ep-delete').addEventListener('click', _confirmDelete);
    }
  };

  async function _save() {
    if (!staged.name.trim()) {
      panel.querySelector('#xd-ep-name')?.focus();
      return;
    }
    const saveBtn = panel.querySelector('#xd-ep-save');
    saveBtn.disabled = true;
    try {
      const allCols = await getColumns();
      if (mode === 'add') {
        const newCol = { id: randomUUID(), name: staged.name.trim(), accounts: staged.accounts };
        allCols.push(newCol);
        await setColumns(allCols);
        const scroll = _container?.querySelector('.xd-scroll');
        // First column added clears the empty scroll
        scroll?.querySelector('.xd-splash')?.remove();
        _mountColumn(newCol, _lastSettings, scroll, /* append */ false);
        _updateColCount();
        closePanel();
      } else {
        const idx = allCols.findIndex(c => c.id === col.id);
        if (idx !== -1) {
          allCols[idx] = { ...allCols[idx], name: staged.name.trim(), accounts: staged.accounts };
          await setColumns(allCols);
        }
        // Re-render the affected column with new data
        const updatedCol = allCols.find(c => c.id === col.id);
        const handle = _colHandles[col.id];
        if (handle && updatedCol) {
          // Replace col reference in column.js's closure by recreating the column.
          const oldDiv = handle.div;
          const newDiv = document.createElement('div');
          oldDiv.parentNode.insertBefore(newDiv, oldDiv);
          oldDiv.remove();
          const newHandle = createColumn(newDiv, updatedCol, _lastSettings);
          _colHandles[col.id] = { div: newDiv, refresh: newHandle.refresh, lastRefreshed: Date.now() };
          // Re-wire board-level events on the new div
          newDiv.addEventListener('xd:refresh',    async () => _doRefresh(col.id, await getSettings(), true));
          newDiv.addEventListener('xd:edit-col',   () => openEditPanel(col.id));
          newDiv.addEventListener('xd:delete-col', () => _confirmDeleteFromMenu(col.id));
          newDiv.addEventListener('xd:move-left',  () => _moveColumn(col.id, -1));
          newDiv.addEventListener('xd:move-right', () => _moveColumn(col.id,  1));
          newDiv.addEventListener('xd:drop-on',    e => _reorderByDrop(e.detail.fromId, col.id));
        }
        closePanel();
      }
    } catch (err) {
      console.error('[xdeck] save failed:', err);
      saveBtn.disabled = false;
      _showSaveError(panel, 'Save failed — check console');
    }
  }

  function _showSaveError(panel, msg) {
    const footer = panel.querySelector('.xd-ep-footer');
    let errEl = footer.querySelector('.xd-ep-save-error');
    if (!errEl) {
      errEl = document.createElement('span');
      errEl.className = 'xd-ep-save-error';
      errEl.style.cssText = 'color:var(--xd-danger);font-size:11px;margin-right:auto';
      footer.insertBefore(errEl, footer.firstChild);
    }
    errEl.textContent = msg;
  }

  function _confirmDelete() {
    const footer = panel.querySelector('.xd-ep-footer');
    footer.innerHTML = `
      <span class="xd-ep-confirm">Delete <strong>${escHtml(col.name)}</strong>?</span>
      <button class="vs-btn vs-btn-soft vs-btn-sm" id="xd-ep-del-cancel">Cancel</button>
      <button class="vs-btn vs-btn-sm" id="xd-ep-del-yes" style="background:var(--xd-danger);color:#fff;border-color:transparent">Delete</button>
    `;
    footer.querySelector('#xd-ep-del-cancel').addEventListener('click', renderPanel);
    footer.querySelector('#xd-ep-del-yes').addEventListener('click', async () => {
      const allCols = await getColumns();
      await setColumns(allCols.filter(c => c.id !== col.id));
      _colHandles[col.id]?.div?.remove();
      delete _colHandles[col.id];
      _updateColCount();
      closePanel();
    });
  }

  renderPanel();
  area.appendChild(panel);
  setTimeout(() => panel.querySelector('#xd-ep-name')?.focus(), 0);

  _escHandler = e => { if (e.key === 'Escape') closePanel(); };
  document.addEventListener('keydown', _escHandler);
}

function closePanel() {
  document.querySelector('.xd-edit-panel')?.remove();
  document.querySelectorAll('.xd-column.xd-editing').forEach(el => el.classList.remove('xd-editing'));
  if (_escHandler) {
    document.removeEventListener('keydown', _escHandler);
    _escHandler = null;
  }
}

// Delete from the overflow menu (no confirmation — fast path; user can re-add
// via the + slot if they misclicked). If you'd prefer a confirm here, change
// this to call openEditPanel(colId) and have them hit Delete inside.
async function _confirmDeleteFromMenu(colId) {
  const cols = await getColumns();
  await setColumns(cols.filter(c => c.id !== colId));
  _colHandles[colId]?.div?.remove();
  delete _colHandles[colId];
  _updateColCount();
}

// ─────────────────────────────────────────────────────────
// Teardown
// ─────────────────────────────────────────────────────────
function _teardown(container) {
  container.innerHTML = '';
  _colHandles = {};
  if (_escHandler) { document.removeEventListener('keydown', _escHandler); _escHandler = null; }
  if (_refreshTimer) { clearTimeout(_refreshTimer); _refreshTimer = null; }
  if (_displayTimer) { clearTimeout(_displayTimer); _displayTimer = null; }
}

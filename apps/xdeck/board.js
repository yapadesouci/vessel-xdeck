// apps/xdeck/board.js
import { getColumns, setColumns, getSettings } from './state.js';
import { createColumn } from './column.js';

function randomUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

// Module-level state, cleared on each render()
let _colHandles = {};   // colId → { div, refresh }
let _escHandler = null;
let _container  = null; // set by render(); used by save/delete paths to re-render

export async function render(container) {
  _container = container;
  _teardown(container);

  const [columns, settings] = await Promise.all([getColumns(), getSettings()]);

  const topbar    = _buildTopbar(columns, settings);
  const boardArea = document.createElement('div');
  boardArea.className = 'xd-board-area';

  const scroll = document.createElement('div');
  scroll.className = 'xd-scroll';
  boardArea.appendChild(scroll);

  container.appendChild(topbar);
  container.appendChild(boardArea);

  if (!settings.rapidApiKey) {
    const splash = document.createElement('div');
    splash.className = 'xd-splash';
    splash.innerHTML = 'Enter your RapidAPI key in <strong>Settings</strong> to get started.';
    scroll.appendChild(splash);
    return;
  }

  for (const col of columns) {
    const div = document.createElement('div');
    scroll.appendChild(div);
    const handle = createColumn(div, col, settings);
    _colHandles[col.id] = { div, refresh: handle.refresh };

    // Reorder + refresh events dispatched by column header buttons
    div.addEventListener('xd:move-left',  () => _moveColumn(col.id, -1, container));
    div.addEventListener('xd:move-right', () => _moveColumn(col.id,  1, container));
    div.addEventListener('xd:refresh', async () => {
      const s = await getSettings();
      _colHandles[col.id]?.refresh(s);
    });
  }

  // Disable ◀ on first column, ▶ on last
  const colDivs = scroll.querySelectorAll('.xd-column');
  colDivs.forEach((d, i) => {
    d.querySelectorAll('.xd-icon-btn')[0].disabled = (i === 0);
    d.querySelectorAll('.xd-icon-btn')[1].disabled = (i === colDivs.length - 1);
  });
}

async function _moveColumn(colId, dir, container) {
  const cols = await getColumns();
  const idx  = cols.findIndex(c => c.id === colId);
  const to   = idx + dir;
  if (to < 0 || to >= cols.length) return;
  [cols[idx], cols[to]] = [cols[to], cols[idx]];
  await setColumns(cols);
  await render(container);
}

function _teardown(container) {
  container.innerHTML = '';
  _colHandles = {};
  if (_escHandler) {
    document.removeEventListener('keydown', _escHandler);
    _escHandler = null;
  }
}

function _buildTopbar(columns, settings) {
  const bar = document.createElement('div');
  bar.className = 'xd-topbar';

  for (const col of columns) {
    const tab = document.createElement('div');
    tab.className = 'xd-tab';
    tab.innerHTML = `
      <span>${escHtml(col.name || 'Untitled')}</span>
      <button class="xd-tab-close xd-icon-btn" title="Remove column">×</button>
    `;
    tab.querySelector('span').addEventListener('click', () => openEditPanel(col.id));
    tab.querySelector('.xd-tab-close').addEventListener('click', e => {
      e.stopPropagation();
      _confirmRemoveColumn(col.id);
    });
    bar.appendChild(tab);
  }

  const addBtn = document.createElement('button');
  addBtn.className = 'vs-btn vs-btn-soft vs-btn-sm';
  addBtn.textContent = '+ Add';
  addBtn.addEventListener('click', () => openAddPanel());
  bar.appendChild(addBtn);

  return bar;
}

async function openEditPanel(colId) {
  const cols = await getColumns();
  const col  = cols.find(c => c.id === colId);
  if (!col) return;
  _openPanel({ mode: 'edit', col });
}

function openAddPanel() {
  _openPanel({ mode: 'add', col: { id: null, name: '', accounts: [] }, cols: null });
}

function _openPanel({ mode, col }) {
  const boardArea = _container?.querySelector('.xd-board-area');
  if (!boardArea) return;

  // Remove existing panel
  boardArea.querySelector('.xd-panel')?.remove();
  if (_escHandler) { document.removeEventListener('keydown', _escHandler); _escHandler = null; }

  const panel = document.createElement('div');
  panel.className = 'xd-panel';

  let staged = { name: col.name, accounts: [...col.accounts] };

  // Named `renderPanel` to avoid shadowing the module-level `render(container)` export
  const renderPanel = () => {
    panel.innerHTML = `
      <div class="xd-panel-header">
        <span>${mode === 'add' ? 'New Column' : 'Edit Column'}</span>
        <button class="xd-icon-btn" id="panel-close" title="Close">×</button>
      </div>
      <div class="xd-panel-body">
        <div class="xd-field">
          <label>Name</label>
          <input class="vs-input" type="text" id="panel-name" value="${escHtml(staged.name)}" placeholder="Column name" />
        </div>
        <div class="xd-field">
          <label>Accounts</label>
          <div class="xd-tags" id="panel-tags">
            ${staged.accounts.map(h => `
              <div class="xd-tag">
                @${escHtml(h)}
                <button class="xd-icon-btn xd-tag-remove" data-handle="${escHtml(h)}" style="font-size:11px">×</button>
              </div>`).join('')}
          </div>
          <div style="display:flex;gap:6px">
            <input class="vs-input" type="text" id="panel-handle" placeholder="@handle" style="flex:1" />
            <button class="vs-btn vs-btn-soft vs-btn-sm" id="panel-add-handle">Add</button>
          </div>
        </div>
        ${mode === 'edit' ? `
          <div id="del-zone">
            <button class="vs-btn vs-btn-sm" style="color:var(--vs-text-muted)" id="btn-del">Delete column</button>
          </div>` : ''}
      </div>
      <div class="xd-panel-footer" style="display:flex;gap:8px">
        <button class="vs-btn vs-btn-primary vs-btn-sm" id="panel-save">Save</button>
        <button class="vs-btn vs-btn-soft vs-btn-sm" id="panel-cancel">Cancel</button>
      </div>
    `;

    // Wire events
    panel.querySelector('#panel-close').addEventListener('click', closePanel);
    panel.querySelector('#panel-cancel').addEventListener('click', closePanel);

    panel.querySelector('#panel-name').addEventListener('input', e => {
      staged.name = e.target.value;
    });

    panel.querySelectorAll('.xd-tag-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        staged.accounts = staged.accounts.filter(h => h !== btn.dataset.handle);
        renderPanel();
      });
    });

    panel.querySelector('#panel-add-handle').addEventListener('click', () => {
      const input = panel.querySelector('#panel-handle');
      const h = input.value.trim().replace(/^@/, '').toLowerCase();
      if (h && !staged.accounts.includes(h)) { staged.accounts.push(h); renderPanel(); }
      else input.value = '';
    });

    panel.querySelector('#panel-handle').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); panel.querySelector('#panel-add-handle').click(); }
    });

    panel.querySelector('#panel-save').addEventListener('click', async () => {
      if (!staged.name.trim()) { panel.querySelector('#panel-name').focus(); return; }
      const allCols = await getColumns();
      if (mode === 'add') {
        allCols.push({ id: randomUUID(), name: staged.name.trim(), accounts: staged.accounts });
      } else {
        const idx = allCols.findIndex(c => c.id === col.id);
        if (idx !== -1) allCols[idx] = { ...allCols[idx], name: staged.name.trim(), accounts: staged.accounts };
      }
      await setColumns(allCols);
      closePanel();
      await render(_container);  // full re-render
    });

    if (mode === 'edit') {
      panel.querySelector('#btn-del').addEventListener('click', _showDelConfirm);
    }
  };

  // Delete flow helpers — defined outside renderPanel to avoid re-definition on each render
  function _showDelConfirm() {
    const delZone = panel.querySelector('#del-zone');
    delZone.innerHTML = `
      <div class="xd-del-confirm">
        Delete this column?
        <button class="vs-btn vs-btn-sm" id="btn-del-confirm">Delete</button>
        <button class="vs-btn vs-btn-soft vs-btn-sm" id="btn-del-cancel">Cancel</button>
      </div>`;
    delZone.querySelector('#btn-del-confirm').addEventListener('click', async () => {
      const allCols = await getColumns();
      await setColumns(allCols.filter(c => c.id !== col.id));
      closePanel();
      await render(_container);
    });
    delZone.querySelector('#btn-del-cancel').addEventListener('click', _showDelButton);
  }

  function _showDelButton() {
    const delZone = panel.querySelector('#del-zone');
    delZone.innerHTML = `<button class="vs-btn vs-btn-sm" style="color:var(--vs-text-muted)" id="btn-del">Delete column</button>`;
    delZone.querySelector('#btn-del').addEventListener('click', _showDelConfirm);
  }

  renderPanel();
  boardArea.appendChild(panel);

  // Focus name input
  setTimeout(() => panel.querySelector('#panel-name')?.focus(), 0);

  // Escape key
  _escHandler = e => { if (e.key === 'Escape') closePanel(); };
  document.addEventListener('keydown', _escHandler);
}

function closePanel() {
  document.querySelector('.xd-board-area .xd-panel')?.remove();
  if (_escHandler) {
    document.removeEventListener('keydown', _escHandler);
    _escHandler = null;
  }
}

async function _confirmRemoveColumn(colId) {
  const allCols = await getColumns();
  await setColumns(allCols.filter(c => c.id !== colId));
  await render(_container);
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

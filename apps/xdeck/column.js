// apps/xdeck/column.js
import { fetchTimeline, ApiAuthError, ApiNotFoundError } from './api.js';
import { formatNumber, formatTimestamp, formatUpdatedAgo, gradFor, escHtml, escAttr, linkify } from './utils.js';

// SVG icon library — inlined so the column self-contains.
const ICONS = {
  drag:     `<svg width="12" height="12" viewBox="0 0 16 16" fill="none"><circle cx="6" cy="4" r="1.2" fill="currentColor"/><circle cx="10" cy="4" r="1.2" fill="currentColor"/><circle cx="6" cy="8" r="1.2" fill="currentColor"/><circle cx="10" cy="8" r="1.2" fill="currentColor"/><circle cx="6" cy="12" r="1.2" fill="currentColor"/><circle cx="10" cy="12" r="1.2" fill="currentColor"/></svg>`,
  refresh:  `<svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M3.5 8a4.5 4.5 0 0 1 7.7-3.2L13 6.5M12.5 8a4.5 4.5 0 0 1-7.7 3.2L3 9.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M13 3.5V6.5H10M3 11.5V8.5H6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  overflow: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none"><circle cx="3.5" cy="8" r="1.3" fill="currentColor"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/><circle cx="12.5" cy="8" r="1.3" fill="currentColor"/></svg>`,
  verified: `<svg viewBox="0 0 22 22" fill="currentColor"><path d="M20.4 9.7l-1.7-2 .3-2.6-2.5-.6L15.2 2 12.9 3 11 2 9.1 3 6.8 2 5.7 4.5 3.2 5l.3 2.6-1.7 2 1.7 2.1-.3 2.6 2.5.5 1.1 2.6L9.1 16l1.9 1 1.9-1 2.3.9 1.1-2.6 2.5-.5-.3-2.6 1.9-2.1zM9.5 14.5l-3.4-3.4 1.4-1.4 2 2 5-5 1.4 1.4-6.4 6.4z"/></svg>`,
  reply:    `<svg viewBox="0 0 24 24" fill="none"><path d="M2.6 11.4c0-4.9 4-8.9 8.9-8.9s8.9 4 8.9 8.9c0 4.9-4 8.9-8.9 8.9-1.2 0-2.3-.2-3.4-.7l-4.8 1.6 1.6-4.5c-1.4-1.5-2.3-3.5-2.3-5.3z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
  rt:       `<svg viewBox="0 0 24 24" fill="none"><path d="M5 9V6a1 1 0 0 1 1-1h11M3 9l2-3 2 3M19 15v3a1 1 0 0 1-1 1H7m12-4l-2 3-2-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  like:     `<svg viewBox="0 0 24 24" fill="none"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.7A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
};

export function createColumn(div, col, settings) {
  div.className = 'xd-column';
  div.dataset.colId = col.id;
  _renderColumn(div, col, settings);
  return {
    refresh: (s) => _renderColumn(div, col, s),
  };
}

async function _renderColumn(div, col, settings) {
  div.innerHTML = '';
  const header  = _buildHeader(div, col);
  const chips   = _buildAccountsStrip(col, /* errors */ null);
  const tweetsEl = document.createElement('div');
  tweetsEl.className = 'xd-col-tweets';

  div.appendChild(header);
  if (chips) div.appendChild(chips);
  div.appendChild(tweetsEl);

  if (!settings.rapidApiKey) {
    _showColState(tweetsEl, 'Configure your API key in Settings');
    return;
  }
  if (!col.accounts.length) {
    _showColState(tweetsEl, 'No accounts yet', 'Click the column name to add some');
    return;
  }

  _showSpinner(tweetsEl);

  const results = await Promise.allSettled(
    col.accounts.map(h => fetchTimeline(h, settings).then(tweets => ({ handle: h, tweets })))
  );

  const ok = results
    .map(r => r.status === 'fulfilled' ? r.value : null)
    .filter(Boolean);
  const failed = results
    .map((r, i) => r.status === 'rejected' ? { handle: col.accounts[i], error: r.reason } : null)
    .filter(Boolean);

  // Rebuild content; reuse the existing header node (avoids duplicate listeners)
  div.innerHTML = '';
  div.appendChild(header);
  div.appendChild(_buildAccountsStrip(col, failed));

  // Update "Updated Xm ago" subtitle now that we have a fetch time
  _setUpdated(header, Date.now());

  const refreshedTweets = document.createElement('div');
  refreshedTweets.className = 'xd-col-tweets';

  if (!ok.length) {
    _showColState(refreshedTweets, _allFailedTitle(failed), _allFailedSub(failed));
    div.appendChild(refreshedTweets);
    return;
  }

  const allTweets = ok.flatMap(o => o.tweets);
  allTweets.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  const capped = allTweets.slice(0, 50);

  if (!capped.length) {
    _showColState(refreshedTweets, 'No tweets yet');
  } else {
    for (const t of capped) refreshedTweets.appendChild(_tweetCard(t));
  }
  div.appendChild(refreshedTweets);
}

// ─────────────────────────────────────────────────────────
// Header
// ─────────────────────────────────────────────────────────
function _buildHeader(div, col) {
  const h = document.createElement('div');
  h.className = 'xd-col-header';

  // Drag handle — initiates HTML5 drag on the parent column.
  const drag = document.createElement('span');
  drag.className = 'xd-col-drag';
  drag.title = 'Drag to reorder';
  drag.innerHTML = ICONS.drag;
  // mousedown on handle → arm parent for dragging
  drag.addEventListener('mousedown', () => { div.draggable = true; });
  drag.addEventListener('mouseup',   () => { div.draggable = false; });

  // Title block — name + "Updated Xm ago"
  const titleWrap = document.createElement('div');
  titleWrap.className = 'xd-col-titlewrap';
  titleWrap.title = 'Edit column';
  const name = document.createElement('div');
  name.className = 'xd-col-name';
  name.textContent = col.name || 'Untitled';
  const updated = document.createElement('div');
  updated.className = 'xd-col-updated';
  updated.textContent = '';
  titleWrap.appendChild(name);
  titleWrap.appendChild(updated);
  titleWrap.addEventListener('click', () =>
    div.dispatchEvent(new CustomEvent('xd:edit-col', { bubbles: false }))
  );

  // Refresh
  const btnRef = document.createElement('button');
  btnRef.className = 'xd-icon-btn';
  btnRef.title = 'Refresh';
  btnRef.innerHTML = ICONS.refresh;
  btnRef.addEventListener('click', () => {
    btnRef.classList.add('xd-spinning');
    div.dispatchEvent(new CustomEvent('xd:refresh', { bubbles: false }));
    setTimeout(() => btnRef.classList.remove('xd-spinning'), 800);
  });

  // Overflow — popover menu with Edit / Move / Delete
  const btnMore = document.createElement('button');
  btnMore.className = 'xd-icon-btn';
  btnMore.title = 'More';
  btnMore.innerHTML = ICONS.overflow;
  btnMore.addEventListener('click', e => {
    e.stopPropagation();
    _openOverflowMenu(div, btnMore);
  });

  const actions = document.createElement('div');
  actions.className = 'xd-col-actions';
  actions.appendChild(btnRef);
  actions.appendChild(btnMore);

  h.appendChild(drag);
  h.appendChild(titleWrap);
  h.appendChild(actions);

  // Drag-and-drop wiring on the column itself
  _wireDragDrop(div);

  return h;
}

function _setUpdated(headerEl, ts) {
  const el = headerEl.querySelector('.xd-col-updated');
  if (!el) return;
  el.textContent = `Updated ${formatUpdatedAgo(ts)}`;
  // Re-tick once a minute so the label stays accurate without a global timer.
  if (el._tick) clearInterval(el._tick);
  el._tick = setInterval(() => {
    el.textContent = `Updated ${formatUpdatedAgo(ts)}`;
  }, 60_000);
}

function _wireDragDrop(div) {
  div.addEventListener('dragstart', e => {
    e.dataTransfer.setData('text/plain', div.dataset.colId);
    e.dataTransfer.effectAllowed = 'move';
    div.classList.add('xd-dragging');
  });
  div.addEventListener('dragend', () => {
    div.classList.remove('xd-dragging');
    div.draggable = false;
    document.querySelectorAll('.xd-drop-target').forEach(el => el.classList.remove('xd-drop-target'));
  });
  div.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    div.classList.add('xd-drop-target');
  });
  div.addEventListener('dragleave', () => div.classList.remove('xd-drop-target'));
  div.addEventListener('drop', e => {
    e.preventDefault();
    div.classList.remove('xd-drop-target');
    const fromId = e.dataTransfer.getData('text/plain');
    if (fromId && fromId !== div.dataset.colId) {
      div.dispatchEvent(new CustomEvent('xd:drop-on', {
        detail: { fromId, toId: div.dataset.colId },
        bubbles: true,
      }));
    }
  });
}

// ─────────────────────────────────────────────────────────
// Overflow menu
// ─────────────────────────────────────────────────────────
function _openOverflowMenu(div, anchor) {
  // Close any open menu
  document.querySelectorAll('.xd-menu').forEach(m => m.remove());

  const menu = document.createElement('div');
  menu.className = 'xd-menu';
  menu.innerHTML = `
    <button data-act="edit">Edit column</button>
    <button data-act="refresh">Refresh</button>
    <button data-act="move-left">Move left</button>
    <button data-act="move-right">Move right</button>
    <hr>
    <button data-act="delete" class="danger">Delete column</button>
  `;
  document.body.appendChild(menu);

  // Position below-right of the anchor
  const r = anchor.getBoundingClientRect();
  menu.style.top  = (r.bottom + 4) + 'px';
  menu.style.left = (r.right - menu.offsetWidth) + 'px';

  // Disable move-left/right at the ends — read sibling positions live
  const cols = Array.from(div.parentElement.querySelectorAll('.xd-column'));
  const idx  = cols.indexOf(div);
  if (idx <= 0)              menu.querySelector('[data-act="move-left"]').disabled  = true;
  if (idx >= cols.length - 1) menu.querySelector('[data-act="move-right"]').disabled = true;

  const close = () => { menu.remove(); document.removeEventListener('click', onDoc); };
  const onDoc = (e) => { if (!menu.contains(e.target)) close(); };
  setTimeout(() => document.addEventListener('click', onDoc), 0);

  menu.addEventListener('click', e => {
    const act = e.target.closest('button')?.dataset.act;
    if (!act) return;
    close();
    const eventMap = {
      'edit':       'xd:edit-col',
      'refresh':    'xd:refresh',
      'move-left':  'xd:move-left',
      'move-right': 'xd:move-right',
      'delete':     'xd:delete-col',
    };
    div.dispatchEvent(new CustomEvent(eventMap[act], { bubbles: false }));
  });
}

// ─────────────────────────────────────────────────────────
// Accounts strip
// ─────────────────────────────────────────────────────────
function _buildAccountsStrip(col, failed) {
  if (!col.accounts?.length) return null;
  const wrap = document.createElement('div');
  wrap.className = 'xd-col-accounts';
  const failedMap = new Map((failed || []).map(f => [f.handle, f.error]));

  for (const h of col.accounts) {
    const chip = document.createElement('span');
    const isErr = failedMap.has(h);
    chip.className = 'xd-acc-chip' + (isErr ? ' xd-err' : '');
    if (isErr) chip.title = _errLabel(failedMap.get(h));
    const [from, to] = gradFor(h);
    chip.innerHTML = `
      <span class="xd-acc-dot" style="--xd-grad-from:${from};--xd-grad-to:${to}">${escHtml((h[0] || '?').toUpperCase())}</span>
      @${escHtml(h)}
    `;
    wrap.appendChild(chip);
  }
  return wrap;
}

// ─────────────────────────────────────────────────────────
// Tweet card
// ─────────────────────────────────────────────────────────
function _tweetCard(t) {
  const card = document.createElement('div');
  card.className = 'xd-tweet';
  const [from, to] = gradFor(t.authorHandle || t.authorName || '?');
  const initials  = (t.authorHandle?.[0] || t.authorName?.[0] || '?').toUpperCase();
  const avatarInner = t.authorAvatar
    ? `<img src="${escAttr(t.authorAvatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : escHtml(initials);
  const verifiedBadge = t.authorVerified ? `<span class="xd-verified">${ICONS.verified}</span>` : '';
  const textHtml = linkify(escHtml(t.text || ''));

  card.innerHTML = `
    <div class="xd-avatar" style="--xd-grad-from:${from};--xd-grad-to:${to}">${avatarInner}</div>
    <div class="xd-tweet-body">
      <div class="xd-tweet-meta">
        <span class="xd-author-name">${escHtml(t.authorName || '')}</span>
        ${verifiedBadge}
        <span class="xd-author-handle">@${escHtml(t.authorHandle || '')}</span>
        <span class="xd-tweet-time">${escHtml(formatTimestamp(t.timestamp))}</span>
      </div>
      <div class="xd-tweet-text">${textHtml}</div>
      <div class="xd-tweet-stats">
        <span class="xd-stat xd-stat-reply">${ICONS.reply}${formatNumber(t.replies)}</span>
        <span class="xd-stat xd-stat-rt">${ICONS.rt}${formatNumber(t.retweets)}</span>
        <span class="xd-stat xd-stat-like">${ICONS.like}${formatNumber(t.likes)}</span>
      </div>
    </div>
  `;
  return card;
}

// ─────────────────────────────────────────────────────────
// State helpers
// ─────────────────────────────────────────────────────────
function _showSpinner(el) {
  el.innerHTML = '<div class="xd-col-state"><div class="xd-spinner"></div></div>';
}
function _showColState(el, msg, sub) {
  el.innerHTML = `<div class="xd-col-state">
    ${escHtml(msg)}
    ${sub ? `<div class="xd-col-state-sub">${escHtml(sub)}</div>` : ''}
  </div>`;
}

function _errLabel(err) {
  if (err instanceof ApiAuthError)     return 'Invalid API key';
  if (err instanceof ApiNotFoundError) return 'Account not found';
  return 'Failed to load';
}
function _allFailedTitle(failed) {
  if (!failed.length) return 'No tweets';
  const first = failed[0].error;
  if (first instanceof ApiAuthError)     return 'Invalid API key';
  if (first instanceof ApiNotFoundError) return 'No accounts found';
  return 'Failed to load';
}
function _allFailedSub(failed) {
  if (failed.length && failed[0].error instanceof ApiAuthError) return 'Check your key in Settings';
  return failed.length > 1 ? `${failed.length} accounts failed` : null;
}

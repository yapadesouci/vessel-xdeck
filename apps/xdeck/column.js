// apps/xdeck/column.js
import { fetchTimeline, ApiAuthError, ApiNotFoundError } from './api.js';
import { formatNumber, formatTimestamp } from './utils.js';

export function createColumn(div, col, settings) {
  div.className = 'xd-column';
  _renderColumn(div, col, settings);
  return { refresh: (s) => _renderColumn(div, col, s) };
}

async function _renderColumn(div, col, settings) {
  div.innerHTML = '';
  const header  = _buildHeader(div, col);
  const stateEl = document.createElement('div');
  stateEl.className = 'xd-col-tweets';
  div.appendChild(header);
  div.appendChild(stateEl);

  if (!settings.rapidApiKey) {
    _showColState(stateEl, 'Configure your API key in Settings');
    return;
  }

  if (!col.accounts.length) {
    _showColState(stateEl, 'No accounts — click the column name to add some');
    return;
  }

  _showSpinner(stateEl);

  const results = await Promise.allSettled(
    col.accounts.map(h => fetchTimeline(h, settings).then(tweets => ({ handle: h, tweets })))
  );

  // Use index from original map — col.accounts[i] gives the handle for rejected results
  const ok     = results.map(r => r.status === 'fulfilled' ? r.value : null).filter(Boolean);
  const failed = results
    .map((r, i) => r.status === 'rejected' ? { handle: col.accounts[i], error: r.reason } : null)
    .filter(Boolean);

  // Rebuild content area; reuse existing header node (avoids duplicate event listeners)
  div.innerHTML = '';
  div.appendChild(header);

  if (failed.length && ok.length) {
    // Partial failure — show per-account tags
    const tagsEl = document.createElement('div');
    tagsEl.className = 'xd-err-tags';
    for (const { handle, error } of failed) {
      const tag = document.createElement('span');
      tag.className = 'xd-err-tag';
      tag.textContent = `@${handle}: ${_errLabel(error)}`;
      tagsEl.appendChild(tag);
    }
    div.appendChild(tagsEl);
  }

  const tweetsEl = document.createElement('div');
  tweetsEl.className = 'xd-col-tweets';

  if (!ok.length) {
    // All failed — show column-level error
    const isNetwork = failed.some(f => !(f.error instanceof ApiAuthError) && !(f.error instanceof ApiNotFoundError));
    if (isNetwork) {
      _showNetworkError(tweetsEl, () => _renderColumn(div, col, settings));
    } else {
      _showColState(tweetsEl, _allFailedMessage(failed));
    }
    div.appendChild(tweetsEl);
    return;
  }

  const allTweets = ok.flatMap(o => o.tweets);
  allTweets.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  const capped = allTweets.slice(0, 50);

  if (!capped.length) {
    _showColState(tweetsEl, 'No tweets');
  } else {
    for (const t of capped) tweetsEl.appendChild(_tweetCard(t));
  }
  div.appendChild(tweetsEl);
}

function _buildHeader(div, col) {
  const h = document.createElement('div');
  h.className = 'xd-col-header';

  // ◀ move left — dispatches event; board.js listens and handles reorder
  const btnL = document.createElement('button');
  btnL.className = 'xd-icon-btn';
  btnL.textContent = '◀';
  btnL.title = 'Move left';
  btnL.addEventListener('click', () => div.dispatchEvent(new CustomEvent('xd:move-left', { bubbles: false })));

  const name = document.createElement('span');
  name.className = 'xd-col-name';
  name.textContent = col.name || 'Untitled';
  name.dataset.colId = col.id;

  // ▶ move right
  const btnR = document.createElement('button');
  btnR.className = 'xd-icon-btn';
  btnR.textContent = '▶';
  btnR.title = 'Move right';
  btnR.addEventListener('click', () => div.dispatchEvent(new CustomEvent('xd:move-right', { bubbles: false })));

  // ↻ refresh
  const btnRef = document.createElement('button');
  btnRef.className = 'xd-icon-btn';
  btnRef.textContent = '↻';
  btnRef.title = 'Refresh';
  btnRef.addEventListener('click', () => div.dispatchEvent(new CustomEvent('xd:refresh', { bubbles: false })));

  h.appendChild(btnL);
  h.appendChild(name);
  h.appendChild(btnR);
  h.appendChild(btnRef);
  return h;
}

function _tweetCard(t) {
  const card = document.createElement('div');
  card.className = 'xd-tweet';
  card.innerHTML = `
    <div class="xd-avatar">${(t.authorHandle[0] ?? '?').toUpperCase()}</div>
    <div class="xd-tweet-body">
      <div class="xd-tweet-meta">
        <span class="xd-author-name">${escHtml(t.authorName)}</span>
        <span class="xd-author-handle">@${escHtml(t.authorHandle)}</span>
        <span class="xd-tweet-time">${formatTimestamp(t.timestamp)}</span>
      </div>
      <div class="xd-tweet-text">${escHtml(t.text)}</div>
      <div class="xd-tweet-stats">
        <span>💬 ${formatNumber(t.replies)}</span>
        <span>🔁 ${formatNumber(t.retweets)}</span>
        <span>♡ ${formatNumber(t.likes)}</span>
      </div>
    </div>
  `;
  return card;
}

function _showSpinner(el) {
  el.innerHTML = '<div class="xd-col-state"><div class="xd-spinner"></div></div>';
}

function _showColState(el, msg) {
  el.innerHTML = `<div class="xd-col-state">${escHtml(msg)}</div>`;
}

function _showNetworkError(el, retryFn) {
  el.innerHTML = `<div class="xd-col-state">Failed to load<br/><button class="vs-btn vs-btn-soft vs-btn-sm xd-retry-btn">Retry</button></div>`;
  el.querySelector('.xd-retry-btn').addEventListener('click', retryFn);
}

function _errLabel(err) {
  if (err instanceof ApiAuthError)     return 'invalid key';
  if (err instanceof ApiNotFoundError) return 'not found';
  return 'failed';
}

function _allFailedMessage(failed) {
  if (!failed.length) return 'No tweets';
  const first = failed[0].error;
  if (first instanceof ApiAuthError)     return 'Invalid API key';
  if (first instanceof ApiNotFoundError) return 'No accounts found';
  return 'Failed to load';
}

// Safe for text content only — does not encode " so do not use in attribute values
function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

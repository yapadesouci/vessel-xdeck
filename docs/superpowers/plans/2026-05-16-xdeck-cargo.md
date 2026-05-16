# XDeck Cargo App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a TweetDeck-style multi-column Twitter timeline dashboard as a Vessel cargo app (vanilla JS + ES modules, zipped static web app).

**Architecture:** Ten ES module files in `apps/xdeck/` loaded via `<script type="module">`. `board.js` owns column DOM lifecycle; `column.js` fetches and renders tweets; `api.js` wraps RapidAPI; `state.js` persists to `vessel.storage`. Two Vessel sections (Feed / Settings) control which view renders.

**Tech Stack:** Vanilla JS (ES modules), Vessel SDK (`vessel://sdk.js` + `vessel://sdk.css`), RapidAPI twitter-api45, Node.js built-in test runner (`node:test`) for pure functions, `zip` CLI for build.

**Spec:** `docs/superpowers/specs/2026-05-16-xdeck-cargo-design.md`
**Reference app:** `/Users/icode/Documents/projects/vessel-todo/`

---

## File Map

| File | Create/Modify | Role |
|------|--------------|------|
| `manifest.json` | Create | App metadata, storage permission |
| `package.json` | Create | `npm run pack` script |
| `scripts/pack.js` | Create | Zips app into `dist/vessel-xdeck.zip` |
| `apps/xdeck/index.html` | Create | HTML shell, script loading order |
| `apps/xdeck/app.css` | Create | Vessel CSS variables, layout |
| `apps/xdeck/utils.js` | Create | Pure functions: `formatNumber`, `formatTimestamp` |
| `apps/xdeck/state.js` | Create | `vessel.storage` wrapper with defaults |
| `apps/xdeck/api.js` | Create | RapidAPI fetch + response normalization |
| `apps/xdeck/settings.js` | Create | Settings form view |
| `apps/xdeck/column.js` | Create | Per-column tweet list |
| `apps/xdeck/board.js` | Create | Feed layout, top bar, edit panel |
| `apps/xdeck/app.js` | Create | Vessel SDK init, section routing |
| `apps/xdeck/tests/test-utils.js` | Create | Node tests for `formatNumber`, `formatTimestamp` |
| `apps/xdeck/tests/test-api.js` | Create | Node tests for `normalizeTweet` |
| `apps/xdeck/tests/test-state.js` | Create | Node tests for `getSettings` defaults |

**Script loading order in `index.html`:** `vessel://sdk.js` (sets `window.vessel`) → `vessel://sdk.css` (defines `--vs-*`) → `app.css` → `<script type="module" src="app.js">` (app.js imports all others).

---

## Task 1: Project Scaffold

**Files:**
- Create: `manifest.json`
- Create: `package.json`
- Create: `scripts/pack.js`

- [ ] **Step 1: Create `manifest.json`**

```json
{
  "id": "vessel-xdeck",
  "name": "XDeck",
  "version": "1.0.0",
  "author": "vessel",
  "description": "Multi-column Twitter timeline dashboard.",
  "apps": [
    {
      "id": "xdeck",
      "name": "XDeck",
      "entry": "apps/xdeck/index.html",
      "permissions": ["storage"]
    }
  ]
}
```

- [ ] **Step 2: Create `package.json`**

```json
{
  "name": "vessel-xdeck",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "pack": "node scripts/pack.js",
    "test": "node --test apps/xdeck/tests/"
  }
}
```

- [ ] **Step 3: Create `scripts/pack.js`**

```js
import { execSync } from 'child_process'
import { mkdirSync, rmSync, existsSync } from 'fs'

if (!existsSync('dist')) mkdirSync('dist')
if (existsSync('dist/vessel-xdeck.zip')) rmSync('dist/vessel-xdeck.zip')

execSync('zip -r dist/vessel-xdeck.zip manifest.json apps/xdeck/ -x "*.DS_Store"', { stdio: 'inherit' })
console.log('Built dist/vessel-xdeck.zip')
```

- [ ] **Step 4: Create required directories**

```bash
mkdir -p apps/xdeck/tests
```

- [ ] **Step 5: Commit**

```bash
git add manifest.json package.json scripts/
git commit -m "feat: scaffold vessel-xdeck project"
```

---

## Task 2: Utility Functions + Tests

Pure functions with no browser dependencies — testable in Node.

**Files:**
- Create: `apps/xdeck/utils.js`
- Create: `apps/xdeck/tests/test-utils.js`

- [ ] **Step 1: Write failing tests first**

```js
// apps/xdeck/tests/test-utils.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatNumber, formatTimestamp } from '../utils.js';

test('formatNumber: < 1000 returns as-is', () => {
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(999), '999');
});

test('formatNumber: >= 1000 formats as k', () => {
  assert.equal(formatNumber(1000), '1k');
  assert.equal(formatNumber(1200), '1.2k');
  assert.equal(formatNumber(10000), '10k');
});

test('formatTimestamp: just now', () => {
  const now = new Date().toISOString();
  assert.equal(formatTimestamp(now), 'just now');
});

test('formatTimestamp: minutes', () => {
  const t = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  assert.equal(formatTimestamp(t), '5m');
});

test('formatTimestamp: hours', () => {
  const t = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  assert.equal(formatTimestamp(t), '3h');
});

test('formatTimestamp: days', () => {
  const t = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  assert.equal(formatTimestamp(t), '2d');
});

test('formatTimestamp: old date shows MMM D', () => {
  const t = new Date('2025-01-05T10:00:00Z').toISOString();
  const result = formatTimestamp(t);
  assert.match(result, /Jan 5/);
});
```

- [ ] **Step 2: Run tests — expect failure**

```bash
node --test apps/xdeck/tests/test-utils.js
```

Expected: `ERR_MODULE_NOT_FOUND` (utils.js doesn't exist yet).

- [ ] **Step 3: Implement `utils.js`**

```js
// apps/xdeck/utils.js

export function formatNumber(n) {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return (Math.floor(k * 10) / 10) + 'k';
}

export function formatTimestamp(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diff / 1000);
  const min = Math.floor(sec / 60);
  const hr  = Math.floor(min / 60);
  const day = Math.floor(hr  / 24);

  if (sec < 60)  return 'just now';
  if (min < 60)  return `${min}m`;
  if (hr  < 24)  return `${hr}h`;
  if (day < 30)  return `${day}d`;

  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
node --test apps/xdeck/tests/test-utils.js
```

Expected: all 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/xdeck/utils.js apps/xdeck/tests/test-utils.js
git commit -m "feat: add formatNumber and formatTimestamp utilities"
```

---

## Task 3: State Module + Tests

Thin async wrappers around `vessel.storage` with owned defaults.

**Files:**
- Create: `apps/xdeck/state.js`
- Create: `apps/xdeck/tests/test-state.js`

- [ ] **Step 1: Write failing tests**

```js
// apps/xdeck/tests/test-state.js
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Mock vessel global before importing state.js
const store = {};
global.vessel = {
  storage: {
    async get(k) { return store[k]; },
    async set(k, v) { store[k] = v; }
  }
};

// Clear store before each test
beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; });

const { getColumns, setColumns, getSettings, setSettings } = await import('../state.js');

test('getColumns returns empty array when nothing stored', async () => {
  const result = await getColumns();
  assert.deepEqual(result, []);
});

test('setColumns + getColumns roundtrip', async () => {
  const cols = [{ id: '1', name: 'Tech', accounts: ['elonmusk'] }];
  await setColumns(cols);
  assert.deepEqual(await getColumns(), cols);
});

test('getSettings returns defaults when nothing stored', async () => {
  const s = await getSettings();
  assert.equal(s.rapidApiKey, '');
  assert.equal(s.rapidApiHost, 'twitter-api45.p.rapidapi.com');
});

test('getSettings merges stored values over defaults', async () => {
  await setSettings({ rapidApiKey: 'mykey' });
  const s = await getSettings();
  assert.equal(s.rapidApiKey, 'mykey');
  assert.equal(s.rapidApiHost, 'twitter-api45.p.rapidapi.com');
});
```

- [ ] **Step 2: Run — expect failure**

```bash
node --test apps/xdeck/tests/test-state.js
```

Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `state.js`**

```js
// apps/xdeck/state.js

const COLS_KEY = 'xdeck:columns';
const SETTINGS_KEY = 'xdeck:settings';

const SETTINGS_DEFAULTS = {
  rapidApiKey: '',
  rapidApiHost: 'twitter-api45.p.rapidapi.com'
};

export async function getColumns() {
  const stored = await vessel.storage.get(COLS_KEY);
  return stored?.columns ?? [];
}

export async function setColumns(columns) {
  await vessel.storage.set(COLS_KEY, { columns });
}

export async function getSettings() {
  const stored = await vessel.storage.get(SETTINGS_KEY);
  return { ...SETTINGS_DEFAULTS, ...stored };
}

export async function setSettings(settings) {
  const current = await getSettings();
  await vessel.storage.set(SETTINGS_KEY, { ...current, ...settings });
}
```

- [ ] **Step 4: Run — expect pass**

```bash
node --test apps/xdeck/tests/test-state.js
```

Expected: all 4 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/xdeck/state.js apps/xdeck/tests/test-state.js
git commit -m "feat: add state module with vessel.storage persistence"
```

---

## Task 4: API Module + Tests

RapidAPI wrapper. Only `normalizeTweet` is unit-tested (no network in tests).

**Files:**
- Create: `apps/xdeck/api.js`
- Create: `apps/xdeck/tests/test-api.js`

- [ ] **Step 1: Write failing tests**

```js
// apps/xdeck/tests/test-api.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTweet, ApiAuthError, ApiNotFoundError, ApiError, NetworkError } from '../api.js';

const rawTweet = {
  tweet_id: '123',
  text: 'Hello world',
  created_at: '2025-01-05T10:00:00Z',
  author: { name: 'Alice', screen_name: 'alice' },
  replies: 5,
  retweets: 10,
  favorites: 42
};

test('normalizeTweet maps all fields correctly', () => {
  const t = normalizeTweet(rawTweet);
  assert.equal(t.id, '123');
  assert.equal(t.text, 'Hello world');
  assert.equal(t.timestamp, '2025-01-05T10:00:00Z');
  assert.equal(t.authorName, 'Alice');
  assert.equal(t.authorHandle, 'alice');
  assert.equal(t.replies, 5);
  assert.equal(t.retweets, 10);
  assert.equal(t.likes, 42);
});

test('ApiAuthError is an Error', () => {
  const e = new ApiAuthError('bad key');
  assert.ok(e instanceof Error);
  assert.ok(e instanceof ApiAuthError);
});

test('ApiNotFoundError is an Error', () => {
  const e = new ApiNotFoundError('not found');
  assert.ok(e instanceof Error);
  assert.ok(e instanceof ApiNotFoundError);
});

test('ApiError is an Error', () => {
  assert.ok(new ApiError('oops') instanceof Error);
});

test('NetworkError is an Error', () => {
  assert.ok(new NetworkError('net') instanceof Error);
});
```

- [ ] **Step 2: Run — expect failure**

```bash
node --test apps/xdeck/tests/test-api.js
```

Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `api.js`**

```js
// apps/xdeck/api.js

export class ApiAuthError    extends Error {}
export class ApiNotFoundError extends Error {}
export class ApiError         extends Error {}
export class NetworkError     extends Error {}

export function normalizeTweet(raw) {
  return {
    id:           String(raw.tweet_id),
    text:         raw.text,
    timestamp:    raw.created_at,
    authorName:   raw.author.name,
    authorHandle: raw.author.screen_name,
    replies:      raw.replies   ?? 0,
    retweets:     raw.retweets  ?? 0,
    likes:        raw.favorites ?? 0
  };
}

export async function fetchTimeline(handle, settings) {
  const url = `https://${settings.rapidApiHost}/timeline.php?screenname=${encodeURIComponent(handle)}`;
  let res;
  try {
    res = await fetch(url, {
      headers: {
        'X-RapidAPI-Key':  settings.rapidApiKey,
        'X-RapidAPI-Host': settings.rapidApiHost
      }
    });
  } catch (err) {
    throw new NetworkError(err.message);
  }

  if (res.status === 401 || res.status === 403) throw new ApiAuthError(`HTTP ${res.status}`);
  if (res.status === 404)                        throw new ApiNotFoundError(`@${handle} not found`);
  if (!res.ok)                                   throw new ApiError(`HTTP ${res.status}`);

  const data = await res.json();
  const tweets = Array.isArray(data) ? data : (data.timeline ?? []);
  return tweets.map(normalizeTweet);
}
```

- [ ] **Step 4: Run — expect pass**

```bash
node --test apps/xdeck/tests/test-api.js
```

Expected: all 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/xdeck/api.js apps/xdeck/tests/test-api.js
git commit -m "feat: add api module with RapidAPI wrapper and typed errors"
```

---

## Task 5: HTML Shell + CSS

Base layout and all styling. No JS logic.

**Files:**
- Create: `apps/xdeck/index.html`
- Create: `apps/xdeck/app.css`

- [ ] **Step 1: Create `index.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>XDeck</title>
  <link rel="stylesheet" href="vessel://sdk.css" />
  <link rel="stylesheet" href="app.css" />
</head>
<body>
  <div id="app"></div>
  <script src="vessel://sdk.js"></script>
  <script type="module" src="app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Create `app.css`** — all styles using only `--vs-*` variables

```css
/* apps/xdeck/app.css */
* { box-sizing: border-box; }

body {
  margin: 0;
  overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
  -webkit-font-smoothing: antialiased;
  color: var(--vs-text);
}

#app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--vs-bg);
}

/* ── Top bar ─────────────────────────────────────────────── */
.xd-topbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--vs-border);
  background: var(--vs-bg);
  flex-shrink: 0;
  overflow-x: auto;
}

.xd-tab {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 6px;
  background: var(--vs-bg-soft);
  border: 1px solid var(--vs-border);
  color: var(--vs-text);
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}

.xd-tab:hover { border-color: var(--vs-border-strong); }

.xd-tab-close {
  color: var(--vs-text-faint);
  font-size: 14px;
  line-height: 1;
  padding: 0 2px;
}

.xd-tab-close:hover { color: var(--vs-text); }

/* ── Board area (scroll + panel) ────────────────────────── */
.xd-board-area {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.xd-scroll {
  display: flex;
  flex: 1;
  overflow-x: auto;
  overflow-y: hidden;
  gap: 0;
}

/* ── Column ─────────────────────────────────────────────── */
.xd-column {
  display: flex;
  flex-direction: column;
  width: 300px;
  min-width: 300px;
  height: 100%;
  border-right: 1px solid var(--vs-border);
  background: var(--vs-bg);
}

.xd-col-header {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--vs-border);
  background: var(--vs-bg-soft);
  flex-shrink: 0;
}

.xd-col-name {
  flex: 1;
  font-size: 13px;
  font-weight: 600;
  color: var(--vs-text);
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.xd-col-name:hover { color: var(--vs-accent); }

.xd-col-accounts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--vs-border);
  background: var(--vs-bg-soft);
  flex-shrink: 0;
}

.xd-col-account {
  font-size: 11px;
  color: var(--vs-text-muted);
}

.xd-col-tweets {
  flex: 1;
  overflow-y: auto;
}

/* ── Tweet card ─────────────────────────────────────────── */
.xd-tweet {
  padding: 10px 12px;
  border-bottom: 1px solid var(--vs-border);
  display: flex;
  gap: 10px;
}

.xd-tweet:hover { background: var(--vs-bg-soft); }

.xd-avatar {
  width: 34px;
  height: 34px;
  min-width: 34px;
  border-radius: 50%;
  background: var(--vs-accent-bg);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--vs-accent);
}

.xd-tweet-body { flex: 1; min-width: 0; }

.xd-tweet-meta {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-bottom: 4px;
}

.xd-author-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--vs-text);
}

.xd-author-handle, .xd-tweet-time {
  font-size: 12px;
  color: var(--vs-text-muted);
}

.xd-tweet-text {
  font-size: 13px;
  line-height: 1.45;
  color: var(--vs-text);
  word-break: break-word;
  margin-bottom: 6px;
}

.xd-tweet-stats {
  display: flex;
  gap: 14px;
  font-size: 12px;
  color: var(--vs-text-faint);
}

/* ── Error tags (per-account inline) ───────────────────── */
.xd-err-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px 10px;
}

.xd-err-tag {
  font-size: 11px;
  color: var(--vs-text-muted);
  background: var(--vs-bg-soft);
  border: 1px solid var(--vs-border);
  border-radius: 4px;
  padding: 2px 6px;
}

/* ── Column-level states (loading, error, empty) ────────── */
.xd-col-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 20px;
  text-align: center;
  color: var(--vs-text-muted);
  font-size: 13px;
}

.xd-spinner {
  width: 20px;
  height: 20px;
  border: 2px solid var(--vs-border);
  border-top-color: var(--vs-accent);
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}

@keyframes spin { to { transform: rotate(360deg); } }

/* ── Edit panel ─────────────────────────────────────────── */
.xd-panel {
  width: 280px;
  min-width: 280px;
  border-left: 1px solid var(--vs-border);
  background: var(--vs-bg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.xd-panel-header {
  display: flex;
  align-items: center;
  padding: 10px 12px;
  border-bottom: 1px solid var(--vs-border);
  font-size: 13px;
  font-weight: 600;
  gap: 8px;
}

.xd-panel-header span { flex: 1; }

.xd-panel-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.xd-panel-footer {
  padding: 10px 12px;
  border-top: 1px solid var(--vs-border);
}

.xd-field label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: var(--vs-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 4px;
}

.xd-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}

.xd-tag {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  background: var(--vs-bg-soft);
  border: 1px solid var(--vs-border);
  border-radius: 4px;
  padding: 2px 8px;
  color: var(--vs-text);
}

.xd-del-confirm {
  font-size: 12px;
  color: var(--vs-text-muted);
  display: flex;
  gap: 8px;
  align-items: center;
}

/* ── Settings view ──────────────────────────────────────── */
.xd-settings {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px;
}

.xd-settings-form {
  width: 100%;
  max-width: 380px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.xd-settings h2 {
  font-size: 15px;
  font-weight: 600;
  margin: 0 0 4px;
  color: var(--vs-text);
}

/* ── No-key splash ──────────────────────────────────────── */
.xd-splash {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--vs-text-muted);
  font-size: 14px;
  text-align: center;
  padding: 32px;
}

.xd-splash strong { color: var(--vs-text); }

/* ── Icon buttons ───────────────────────────────────────── */
.xd-icon-btn {
  background: none;
  border: none;
  cursor: pointer;
  color: var(--vs-text-faint);
  padding: 3px 5px;
  border-radius: 4px;
  font-size: 13px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.xd-icon-btn:hover { color: var(--vs-text); background: var(--vs-bg-soft); }
.xd-icon-btn:disabled { opacity: 0.3; cursor: default; }
.xd-icon-btn:disabled:hover { color: var(--vs-text-faint); background: none; }
```

- [ ] **Step 3: Commit**

```bash
git add apps/xdeck/index.html apps/xdeck/app.css
git commit -m "feat: add HTML shell and CSS layout"
```

---

## Task 6: Settings View

**Files:**
- Create: `apps/xdeck/settings.js`

- [ ] **Step 1: Implement `settings.js`**

```js
// apps/xdeck/settings.js
import { getSettings, setSettings } from './state.js';

export async function render(container, onSave) {
  const settings = await getSettings();

  container.innerHTML = `
    <div class="xd-settings">
      <form class="xd-settings-form" id="settings-form">
        <h2>API Settings</h2>
        <div class="xd-field">
          <label for="api-key">RapidAPI Key</label>
          <input class="vs-input" type="password" id="api-key" value="${escHtml(settings.rapidApiKey)}" placeholder="Enter your RapidAPI key" autocomplete="off" />
        </div>
        <div class="xd-field">
          <label for="api-host">API Host</label>
          <input class="vs-input" type="text" id="api-host" value="${escHtml(settings.rapidApiHost)}" />
        </div>
        <button class="vs-btn vs-btn-primary vs-btn-sm" type="submit">Save</button>
      </form>
    </div>
  `;

  container.querySelector('#settings-form').addEventListener('submit', async e => {
    e.preventDefault();
    await setSettings({
      rapidApiKey:  container.querySelector('#api-key').value.trim(),
      rapidApiHost: container.querySelector('#api-host').value.trim()
    });
    onSave();
  });
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
```

- [ ] **Step 2: Manual test plan**

After `app.js` is wired (Task 9), verify:
- [ ] Settings section loads the form with current values
- [ ] Empty API key field shows placeholder text
- [ ] Saving updates vessel.storage and switches to Feed view
- [ ] Saved values are pre-filled on next visit to Settings

- [ ] **Step 3: Commit**

```bash
git add apps/xdeck/settings.js
git commit -m "feat: add settings view"
```

---

## Task 7: Column Module

Per-column tweet fetching and rendering.

**Files:**
- Create: `apps/xdeck/column.js`

- [ ] **Step 1: Implement `column.js`**

```js
// apps/xdeck/column.js
import { fetchTimeline, ApiAuthError, ApiNotFoundError } from './api.js';
import { formatNumber, formatTimestamp } from './utils.js';

export function createColumn(div, col, settings) {
  div.className = 'xd-column';
  _renderColumn(div, col, settings);
  return { refresh: (s) => _renderColumn(div, col, s) };
}

async function _renderColumn(div, col, settings) {
  const header  = _buildHeader(div, col);
  const stateEl = document.createElement('div');
  stateEl.className = 'xd-col-tweets';
  div.innerHTML = '';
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

  // Use index from original map — clean, unambiguous
  const ok     = results.map((r, i) => r.status === 'fulfilled' ? r.value : null).filter(Boolean);
  const failed = results
    .map((r, i) => r.status === 'rejected' ? { handle: col.accounts[i], error: r.reason } : null)
    .filter(Boolean);

  // Rebuild: header + optional error tags + tweet list
  div.innerHTML = '';
  div.appendChild(_buildHeader(div, col));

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
  el.innerHTML = `<div class="xd-col-state">Failed to load<br/><button class="vs-btn vs-btn-soft vs-btn-sm" id="retry-btn">Retry</button></div>`;
  el.querySelector('#retry-btn').addEventListener('click', retryFn);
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

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
```

- [ ] **Step 2: Manual test plan** (verify after Task 9 wiring)

- [ ] Column shows spinner while fetching
- [ ] Column shows tweets sorted newest first
- [ ] "Configure your API key in Settings" shown when key is empty
- [ ] "No accounts" shown on column with empty accounts list
- [ ] Per-account error tags shown on partial failure
- [ ] "Invalid API key" shown when all accounts → 401
- [ ] "No accounts found" shown when all accounts → 404
- [ ] "Failed to load" shown on network errors

- [ ] **Step 3: Commit**

```bash
git add apps/xdeck/column.js
git commit -m "feat: add column module with tweet fetching and error handling"
```

---

## Task 8: Board Module

Top bar (column tabs + Add button) + horizontal column scroll area + edit panel.

**Files:**
- Create: `apps/xdeck/board.js`

- [ ] **Step 1: Implement `board.js`**

```js
// apps/xdeck/board.js
import { getColumns, setColumns, getSettings } from './state.js';
import { createColumn } from './column.js';

// Module-level state, cleared on each render()
let _colHandles = {};   // colId → { div, refresh }
let _escHandler = null;

export async function render(container) {
  // Full teardown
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
      <button class="xd-tab-close xd-icon-btn" data-col-id="${col.id}" title="Remove column">×</button>
    `;
    tab.querySelector('span').addEventListener('click', () => openEditPanel(col.id, columns));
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

async function openEditPanel(colId, columns) {
  const cols    = columns ?? await getColumns();
  const col     = cols.find(c => c.id === colId);
  if (!col) return;
  _openPanel({ mode: 'edit', col, cols });
}

function openAddPanel() {
  _openPanel({ mode: 'add', col: { id: null, name: '', accounts: [] }, cols: null });
}

function _openPanel({ mode, col, cols }) {
  const boardArea = document.querySelector('.xd-board-area');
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
        allCols.push({ id: crypto.randomUUID(), name: staged.name.trim(), accounts: staged.accounts });
      } else {
        const idx = allCols.findIndex(c => c.id === col.id);
        if (idx !== -1) allCols[idx] = { ...allCols[idx], name: staged.name.trim(), accounts: staged.accounts };
      }
      await setColumns(allCols);
      closePanel();
      await render(document.getElementById('app'));  // full re-render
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
      await render(document.getElementById('app'));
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
  await render(document.getElementById('app'));
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
```


- [ ] **Step 2: Manual test plan** (verify after Task 9)

- [ ] Top bar shows one tab per column with `×` to remove
- [ ] `[+ Add]` opens create panel with empty name and accounts
- [ ] Clicking column name opens edit panel beside scroll area
- [ ] Save in edit panel persists name and accounts changes
- [ ] Delete column → inline confirmation → removes column
- [ ] Cancel discards all staged changes
- [ ] Escape closes panel
- [ ] `◀` / `▶` move columns; disabled at edges
- [ ] `↻` refreshes column tweets
- [ ] No-API-key splash shown instead of columns

- [ ] **Step 3: Commit**

```bash
git add apps/xdeck/board.js
git commit -m "feat: add board module with column layout and edit panel"
```

---

## Task 9: App Orchestration

Vessel SDK init, section routing, view swapping.

**Files:**
- Create: `apps/xdeck/app.js`

- [ ] **Step 1: Implement `app.js`**

```js
// apps/xdeck/app.js
import { render as renderBoard } from './board.js';
import { render as renderSettings } from './settings.js';

const app = document.getElementById('app');

await vessel.ready();

vessel.sections.set([
  { id: 'feed',     label: 'Feed'     },
  { id: 'settings', label: 'Settings' }
]);
vessel.sections.setActive('feed');
vessel.sections.onSelect(id => switchView(id));
switchView('feed');   // don't wait for onSelect

async function switchView(id) {
  app.innerHTML = '';
  if (id === 'settings') {
    await renderSettings(app, () => switchView('feed'));
  } else {
    await renderBoard(app);
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/xdeck/app.js
git commit -m "feat: add app orchestration with vessel section routing"
```

---

## Task 10: Pack, Verify, Full Integration Test

- [ ] **Step 1: Run the automated test suite**

```bash
npm test
```

Expected: all 16 tests pass across `test-utils.js`, `test-state.js`, `test-api.js`.

- [ ] **Step 2: Pack the cargo**

```bash
npm run pack
```

Expected output:
```
  adding: manifest.json (...)
  adding: apps/xdeck/index.html (...)
  ...
Built dist/vessel-xdeck.zip
```

- [ ] **Step 3: Verify zip contents**

```bash
unzip -l dist/vessel-xdeck.zip
```

Expected: `manifest.json` + all `apps/xdeck/*.js`, `apps/xdeck/*.css`, `apps/xdeck/index.html`. Tests directory should be excluded (zip command only includes `apps/xdeck/` — tests are nested inside, so add exclusion if needed: `-x "*/tests/*"`).

Update `scripts/pack.js` if tests need excluding:
```js
execSync('zip -r dist/vessel-xdeck.zip manifest.json apps/xdeck/ -x "*.DS_Store" -x "*/tests/*"', { stdio: 'inherit' })
```

- [ ] **Step 4: Full manual integration checklist**

Load the cargo in Vessel (or open `index.html` directly in a browser with a mock `vessel` global for basic layout testing):

**Feed — no API key:**
- [ ] Splash message visible: "Enter your RapidAPI key in Settings to get started."

**Settings:**
- [ ] Navigate to Settings section → form appears
- [ ] Enter RapidAPI key and save → redirects to Feed
- [ ] Revisit Settings → key is pre-filled

**Feed — with API key, no columns:**
- [ ] Top bar shows only `[+ Add]` button

**Add a column:**
- [ ] Click `[+ Add]` → panel opens with empty name, focused
- [ ] Type column name, add one account, Save → column appears
- [ ] Tweets load (or per-account error if handle not found)

**Edit a column:**
- [ ] Click column name → edit panel slides in
- [ ] Change name, add/remove accounts, Save → changes reflected
- [ ] Cancel → no changes
- [ ] Escape → panel closes

**Reorder:**
- [ ] `◀` disabled on first column, `▶` disabled on last
- [ ] Moving a column reorders in top bar and scroll area

**Refresh:**
- [ ] `↻` in column header re-fetches tweets for that column

**Delete column:**
- [ ] `×` on top bar tab removes column immediately (no confirmation needed here per spec)
- [ ] Delete button in edit panel shows inline confirmation

**Multiple columns:**
- [ ] Horizontal scroll works with many columns
- [ ] Each column scrolls independently

- [ ] **Step 5: Commit final state**

```bash
git add -A
git commit -m "feat: complete xdeck cargo app"
```

# XDeck Cargo App — Design Spec

**Date:** 2026-05-16  
**Status:** Draft  
**Source reference:** `/Users/icode/Documents/projects/tweetdeck/`  
**Base template:** `/Users/icode/Documents/projects/vessel-todo/`

---

## Overview

XDeck is a Vessel cargo app that ports the TweetDeck-style multi-column Twitter timeline dashboard into the Vessel platform. Users create custom columns, each tracking one or more Twitter accounts, and see live tweets fetched from the RapidAPI Twitter API displayed side-by-side.

---

## Architecture

### Directory Structure

```
vessel-xdeck/
├── manifest.json           # App metadata and permissions
├── package.json            # npm run pack
├── scripts/
│   └── pack.js             # zips manifest + apps/ → dist/vessel-xdeck.zip
└── apps/xdeck/
    ├── index.html          # loads vessel://sdk.js (injects window.vessel), vessel://sdk.css (defines all --vs-* vars + base reset), app.css, then app.js
    ├── app.js              # init, section routing (feed ↔ settings)
    ├── app.css             # pure Vessel SDK CSS variables only
    ├── state.js            # read/write vessel.storage (columns + settings)
    ├── board.js            # top bar + horizontal column layout + column add/edit panel
    ├── column.js           # per-column tweet fetch, render, refresh
    ├── api.js              # RapidAPI wrapper: fetchTimeline(handle, settings)
    └── settings.js         # settings view: API key + host form
```

### Module Responsibilities & Interfaces

| File | Responsibility | Public exports (called from other modules) |
|------|---------------|-------------|
| `app.js` | `vessel.ready()` init; wires sections; swaps board/settings into `#app` | none — `switchView` is internal |
| `state.js` | All `vessel.storage` reads/writes; owns defaults | `getColumns()`, `setColumns(cols)`, `getSettings()`, `setSettings(s)` |
| `board.js` | Renders top bar + scroll container; owns column DOM lifecycle; manages edit panel | `render(container)` |
| `column.js` | Populates a given `<div>` in-place; fetches tweets; exposes refresh | `createColumn(div, col, settings) → { refresh(settings) }` |
| `api.js` | HTTP fetch against RapidAPI; normalizes response | `fetchTimeline(handle, settings) → Promise<Tweet[]>` |
| `settings.js` | Renders settings form into a given container | `render(container, onSave)` |

**`createColumn` contract:**
- `board.js` creates an empty `<div>` and appends it to the scroll container, then calls `createColumn(div, col, settings)`.
- `column.js` populates that `<div>` in-place (does not create a new node, does not return `el`).
- Returns only `{ refresh(settings) }` — `board.js` holds a map of `colId → { div, refresh }` for later refresh/remove.

**`board.render(container)` contract:**
- Always **tears down** all existing state: removes all column `<div>` nodes, discards all `{ refresh }` handles, removes any open edit panel, removes any active `keydown` (Escape) listener.
- Then rebuilds everything fresh from `state.getColumns()`.
- This makes re-renders safe and idempotent: calling `switchView('feed')` twice is safe.

**Internal functions** (`openEditPanel`, `moveColumn`, `closePanel`) are all private to `board.js` — never called from other modules.

**Import graph (no circular dependencies):**
```
app.js → board.js   → column.js → api.js
       → settings.js
board.js   → state.js
settings.js → state.js
```

---

## Build & Manifest

### `manifest.json`

```json
{
  "id": "vessel-xdeck",
  "name": "XDeck",
  "version": "1.0.0",
  "apps": [
    {
      "id": "xdeck",
      "entry": "apps/xdeck/index.html",
      "permissions": ["storage"]
    }
  ]
}
```

### Build Script

`scripts/pack.js` (copy from vessel-todo, update app name/paths):
- Reads `manifest.json` + all files under `apps/xdeck/`
- Writes `dist/vessel-xdeck.zip`
- Excludes `.DS_Store`

`package.json` scripts: `{ "pack": "node scripts/pack.js" }`

---

## Vessel SDK Integration

### Sections & Initialization Order

```javascript
// app.js — inside vessel.ready() callback
vessel.sections.set([
  { id: 'feed', label: 'Feed' },
  { id: 'settings', label: 'Settings' }
])
vessel.sections.setActive('feed')   // explicit default
vessel.sections.onSelect(id => switchView(id))
switchView('feed')                  // render immediately; don't rely on onSelect firing
```

`onSelect` is not guaranteed to fire on init, so `switchView('feed')` is called directly.

### Storage Keys

| Key | Value |
|-----|-------|
| `xdeck:columns` | `{ columns: [{ id, name, accounts }] }` |
| `xdeck:settings` | `{ rapidApiKey, rapidApiHost }` |

**Defaults owned by `state.js`:** `getSettings()` merges stored values over:
```javascript
{ rapidApiKey: '', rapidApiHost: 'twitter-api45.p.rapidapi.com' }
```
`rapidApiHost` is never `undefined`. `getColumns()` returns `{ columns: [] }` if not yet stored.

Tweet data is **never persisted** — fetched fresh on load and manual refresh.

---

## Data Model

```javascript
// Column (persisted)
{ id: string, name: string, accounts: string[] }

// Tweet (in-memory only)
{
  id: string,
  authorName: string,
  authorHandle: string,
  text: string,
  timestamp: string,   // ISO 8601
  replies: number,
  retweets: number,
  likes: number
}

// Settings (persisted)
{ rapidApiKey: string, rapidApiHost: string }
```

---

## UI Layout

### Feed View — Overall Structure

`board.js` renders two children inside its container:

1. **Top bar** — horizontal tab strip: one tab per column (`name × `) + `[+ Add]` button
2. **Column scroll area** — `overflow-x: auto`, flex row, one fixed-width (`300px`) column panel per column

The top bar and scroll area are both owned by `board.js`.

```
┌──────────────────────────────────────────────────────────┐
│  Col 1 ×   Col 2 ×   Col 3 ×   [+ Add]                  │  ← top bar (board.js)
├──────────────┬──────────────┬──────────────┐             │
│ ◀ Col 1 ▶ ↻  │ ◀ Col 2 ▶ ↻  │ ◀ Col 3 ▶ ↻  │             │  ← column headers
│ @h1 @h2      │ @h3          │ @h4          │             │
├──────────────┼──────────────┼──────────────┤             │
│ tweet card   │ tweet card   │ tweet card   │             │
│ tweet card   │ tweet card   │              │             │
└──────────────┴──────────────┴──────────────┘             │
```

Column header buttons:
- `◀` — move column left (`board.moveColumn(id, 'left')`); disabled on first column
- `▶` — move column right; disabled on last column
- `↻` — refresh this column's tweets
- Column name — opens edit panel

### No API Key State

When `getSettings().rapidApiKey === ''` and Feed is active, `board.js` renders a single centered message in place of the column scroll area:

> "Enter your RapidAPI key in **Settings** to get started."

No column DOM nodes are created. When the user saves a key in Settings and `switchView('feed')` is called, the board re-checks and renders columns normally.

### Add Column Flow

Clicking `[+ Add]` in the top bar opens the edit panel in "create" mode. The panel contains:
- Name input: empty, focused
- Accounts: empty list (add via input + Add button; each addition is immediate)
- **Save button**: generates an ID via `crypto.randomUUID()` (no npm dependency needed), appends to columns, persists via `state.setColumns()`, closes panel, renders new column
- **Cancel button** / `×` / `Escape`: discards all edits, closes panel

No auto-save in create mode — explicit Save required.

### Column Edit Panel

Clicking a column name opens the edit panel in "edit" mode. The panel renders beside the column scroll area (same pattern as vessel-todo's card detail panel — the board area shrinks, panel occupies the right side; the layout is a flex row: `[scroll area | panel]`). Only one panel open at a time; opening another closes the current one.

Panel contents:
- **Name input** — all changes are **deferred** (not auto-saved). A **Save** button at the top of the panel writes the name + current accounts to `state.setColumns()` and closes the panel.
- **Accounts tags** — each handle shown with `×` remove button; removals are staged (not persisted until Save)
- **Add account** — text input + Add button; `@` prefix stripped; duplicates rejected silently; additions are staged
- `◀▶` reorder buttons are in the column header, not this panel
- **Cancel** button / `×` / `Escape`: discards all staged changes, closes panel
- **Delete column** button — at panel bottom; confirms inline ("Delete this column?") → confirm removes from state, closes panel; no staged-change pattern needed (immediate destructive action)

**Escape key**: a `keydown` listener on `document` is added when the panel opens and removed when the panel closes. It fires `closePanel()` regardless of which view is active — this is acceptable since the panel only exists in Feed view.

### Tweet Card

- Avatar: colored circle showing first letter of `authorHandle`; color is `--vs-accent-bg` (consistent, no hashing needed — all avatars use the same VS accent background)
- Author name (`--vs-text`) + @handle (`--vs-text-muted`)
- Tweet text
- Relative timestamp (`--vs-text-faint`): `< 1m → "just now"`, `< 1h → "Xm"`, `< 24h → "Xh"`, `< 30d → "Xd"`, else show `"MMM D"` (e.g., "Jan 5")
- Engagement row (`--vs-text-faint`): `💬 X · 🔁 X · ♡ X` (numbers formatted: ≥1000 → "1.2k")
- No media embedding

### Settings View

Replaces the board container when Settings section is active:
- API Key input (`type="password"`, label: "RapidAPI Key")
- API Host input (label: "API Host", pre-filled from `getSettings().rapidApiHost`)
- Save button: calls `setSettings({...})`, then calls `onSave()` callback (provided by `app.js`) which calls `switchView('feed')`

**Invalid key handling:** no pre-save validation. If the saved key is non-empty but wrong, the 401/403 error surfaces per-column when tweets are fetched. This is intentional.

---

## API Integration

### `api.js` — `fetchTimeline(handle, settings)`

```
GET https://{rapidApiHost}/timeline.php?screenname={handle}
Headers:
  X-RapidAPI-Key: {rapidApiKey}
  X-RapidAPI-Host: {rapidApiHost}
```

Send both headers — the source reference app (`tweetdeck`) sends `X-RapidAPI-Host` and the `twitter-api45` endpoint still accepts it.

Throws typed errors: `ApiAuthError` (401/403), `ApiNotFoundError` (404), `ApiError` (other non-2xx), `NetworkError` (fetch throws).

### Raw Response → Tweet Normalization

RapidAPI `twitter-api45` returns an array of objects. Field mapping:

| Raw field | Tweet field | Notes |
|-----------|-------------|-------|
| `tweet_id` | `id` | string |
| `text` | `text` | string |
| `created_at` | `timestamp` | ISO 8601 string |
| `author.name` | `authorName` | |
| `author.screen_name` | `authorHandle` | |
| `replies` | `replies` | number |
| `retweets` | `retweets` | number |
| `favorites` | `likes` | number |

`author.avatar` is ignored — avatar initial used instead.

### Multi-Account Merge in `column.js`

1. Call `fetchTimeline` for each account in parallel via `Promise.allSettled`
2. Collect fulfilled tweet arrays; collect rejected `{ handle, error }` pairs
3. Merge fulfilled tweets; sort by `timestamp` descending; cap at **50 tweets**
4. Determine display:
   - If all accounts failed → show column-level error (see table below)
   - If some accounts failed, some succeeded → show tweets + per-account error tags for failed handles
   - If all succeeded, 0 tweets → show "No tweets"
   - If all succeeded, tweets present → show tweets

### Error States

**Column-level errors** (replace tweet list entirely):

| Condition | Message |
|-----------|---------|
| `rapidApiKey` is empty | "Configure your API key in Settings" |
| All accounts → `ApiAuthError` (401/403) | "Invalid API key" |
| All accounts → `ApiNotFoundError` (404) | "No accounts found" |
| All accounts → `NetworkError` / other | "Failed to load — [Retry]" |
| All succeeded, 0 tweets | "No tweets" |

**Per-account inline tags** (shown below column header, alongside tweets from other accounts):

| Condition | Tag text |
|-----------|---------|
| One account → `ApiNotFoundError` | `@handle: not found` |
| One account → `ApiAuthError` | `@handle: invalid key` |
| One account → network/other error | `@handle: failed` |

Loading state: spinner centered in column scroll area while fetching.

---

## Styling

Use **the same CSS variables as vessel-todo** (`apps/todo/app.css` is the visual reference). Full set:

| Variable | Usage in XDeck |
|----------|----------------|
| `--vs-bg` | Page background, column background |
| `--vs-bg-soft` | Column header background, tweet card background |
| `--vs-text` | Primary text (author name, tweet text) |
| `--vs-text-muted` | Secondary text (@handle) |
| `--vs-text-faint` | Tertiary text (timestamp, engagement counts) |
| `--vs-border` | Column borders, card borders |
| `--vs-border-strong` | Active/focused element borders |
| `--vs-accent` | Buttons, links, active states |
| `--vs-accent-bg` | Avatar circle background, hover states |

No external CSS framework. No hardcoded colors. Font, spacing, border-radius, and interactive states follow vessel-todo exactly.

---

## Out of Scope

- Export/import JSON (vessel.storage persists column config)
- Media embedding in tweet cards
- Column drag-and-drop reordering (`◀▶` buttons used instead)
- Tweet composition
- Avatar image loading (initial circle used instead)

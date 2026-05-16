# XDeck Cargo App — Design Spec

**Date:** 2026-05-16  
**Status:** Approved  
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
├── manifest.json           # App ID: vessel-xdeck, permissions: storage
├── package.json            # npm run pack
├── scripts/
│   └── pack.js             # zips manifest + apps/ → dist/vessel-xdeck.zip
└── apps/xdeck/
    ├── index.html          # loads vessel://sdk.js, vessel://sdk.css, app.css, then app.js
    ├── app.js              # init, section routing (feed ↔ settings)
    ├── app.css             # pure Vessel SDK CSS variables (--vs-bg, --vs-text, --vs-border)
    ├── state.js            # read/write vessel.storage (columns + settings)
    ├── board.js            # horizontal column layout, add/delete/reorder columns
    ├── column.js           # per-column fetch, render tweets, refresh
    ├── api.js              # RapidAPI wrapper: fetchTimeline(handle, settings)
    └── settings.js         # settings view: API key + host form
```

### Module Responsibilities

| File | Responsibility |
|------|---------------|
| `app.js` | `vessel.ready()` init; wires sections; delegates to `board.js` or `settings.js` based on active section |
| `state.js` | All `vessel.storage` reads/writes; exports `getColumns`, `setColumns`, `getSettings`, `setSettings` |
| `board.js` | Renders horizontal scroll container; manages column add/delete/reorder; opens edit panel |
| `column.js` | Renders one column; fetches tweets via `api.js`; handles loading/error/empty states |
| `api.js` | Single export: `fetchTimeline(handle, settings)` → normalized tweet array |
| `settings.js` | Renders settings form; reads/writes via `state.js` |

---

## Vessel SDK Integration

### Sections

Two fixed sections, set once on init:

```javascript
vessel.sections.set([
  { id: 'feed', label: 'Feed' },
  { id: 'settings', label: 'Settings' }
])
vessel.sections.onSelect(id => app.switchView(id))
```

No `sections-reorder` permission — columns are not sections.

### Storage Keys

| Key | Value |
|-----|-------|
| `xdeck:columns` | `{ columns: [{ id, name, accounts: string[] }] }` |
| `xdeck:settings` | `{ rapidApiKey: string, rapidApiHost: string }` |

Default `rapidApiHost`: `twitter-api45.p.rapidapi.com`

Tweet data is **never persisted** — fetched fresh on load and manual refresh.

---

## Data Model

```javascript
// Column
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

// Settings
{ rapidApiKey: string, rapidApiHost: string }
```

---

## UI Layout

### Feed View

```
┌──────────────────────────────────────────────────────────┐
│ [Feed]  Column 1 ×  Column 2 ×  Column 3 ×  [+ Add]     │  ← top bar
├──────────────┬──────────────┬──────────────┐             │
│ @handle1     │ @handle2     │ @handle3     │             │
│ [↻ Refresh]  │ [↻ Refresh]  │ [↻ Refresh]  │             │
├──────────────┼──────────────┼──────────────┤             │
│ tweet card   │ tweet card   │ tweet card   │             │
│ tweet card   │ tweet card   │              │             │
│ ...          │ ...          │              │             │
└──────────────┴──────────────┴──────────────┘             │
```

- Horizontal scroll, fixed-width columns (280–320px each)
- Each column is independently scrollable vertically

### Column Edit Panel

Clicking a column name opens a detail panel (same pattern as vessel-todo card panel):
- Rename column (text input)
- Add account (text input, strips leading `@`)
- Remove account (× tag per handle)
- Delete column (destructive button at bottom)

### Tweet Card

- Avatar initial (colored circle, no image loading)
- Author name + @handle
- Tweet text
- Relative timestamp (e.g., "2h", "1d")
- Engagement row: replies · retweets · likes (formatted, e.g., "1.2k")
- No media embedding (consistent with VS aesthetic)

### Settings View

Replaces the board area when the Settings section is active:
- API Key input (password type)
- API Host input (text, pre-filled with default)
- Save button
- If no key set and user is on Feed view: inline prompt "Configure your API key in Settings"

---

## API Integration

### `api.js` — `fetchTimeline(handle, settings)`

```
GET https://{rapidApiHost}/timeline.php?screenname={handle}
Headers:
  X-RapidAPI-Key: {rapidApiKey}
  X-RapidAPI-Host: {rapidApiHost}
```

Response normalized to tweet objects. `column.js` calls this for each account in parallel via `Promise.allSettled`, merges arrays, sorts by `timestamp` descending.

### Error States (per column)

| Condition | Message |
|-----------|---------|
| No API key configured | "Configure your API key in Settings" |
| 401 / 403 | "Invalid API key" |
| 404 | "@handle not found" |
| Network error | "Failed to load — [Retry]" |
| Empty result | "No tweets" |

Loading state: spinner while fetching (same style as vessel-todo).

---

## Styling

- **Only** Vessel SDK CSS variables: `--vs-bg`, `--vs-text`, `--vs-border`
- Same font, spacing, and component style as vessel-todo
- No external CSS framework, no hardcoded colors
- Column cards follow vessel-todo card visual style

---

## Build

Identical to vessel-todo:
- `npm run pack` → `scripts/pack.js` zips `manifest.json` + `apps/xdeck/` → `dist/vessel-xdeck.zip`

---

## Out of Scope

- Export/import (vessel.storage already persists column config)
- Media embedding in tweet cards
- Column reordering via drag-and-drop (left/right reorder buttons in column header instead)
- Tweet composition

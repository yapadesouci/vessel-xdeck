// apps/xdeck/app.js
import { render as renderBoard } from './board.js';
import { render as renderSettings } from './settings.js';
import { getSettings } from './state.js';

const app = document.getElementById('app');

const feedEl     = document.createElement('div');
const settingsEl = document.createElement('div');
feedEl.id     = 'xd-view-feed';
settingsEl.id = 'xd-view-settings';
app.appendChild(feedEl);
app.appendChild(settingsEl);

let _activeView   = null;
let _feedLoadedAt = null;

await vessel.ready();

vessel.sections.set([
  { id: 'feed',     name: 'Feed'     },
  { id: 'settings', name: 'Settings' }
]);
vessel.sections.setActive('feed');
vessel.sections.onSelect(id => switchView(id));
switchView('feed');

async function switchView(id) {
  if (_activeView === id) return;
  _activeView = id;
  vessel.sections.setActive(id);

  feedEl.style.display     = id === 'feed'     ? '' : 'none';
  settingsEl.style.display = id === 'settings' ? '' : 'none';

  if (id === 'settings') {
    settingsEl.innerHTML = '';
    await renderSettings(settingsEl, () => switchView('feed'));
  } else {
    const settings   = await getSettings();
    const intervalMs = (Number(settings.refreshIntervalMinutes) || 60) * 60 * 1000;
    const stale      = !_feedLoadedAt || (Date.now() - _feedLoadedAt > intervalMs);
    if (stale) {
      _feedLoadedAt = Date.now();
      await renderBoard(feedEl);
    }
  }
  _activeView = null;
}

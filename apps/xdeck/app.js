// apps/xdeck/app.js
import { render as renderBoard } from './board.js';
import { render as renderSettings } from './settings.js';

const app = document.getElementById('app');

let _activeView = null;

await vessel.ready();

vessel.sections.set([
  { id: 'feed',     name: 'Feed'     },
  { id: 'settings', name: 'Settings' }
]);
vessel.sections.setActive('feed');
vessel.sections.onSelect(id => switchView(id));
switchView('feed');   // don't wait for onSelect

async function switchView(id) {
  if (_activeView === id) return;
  _activeView = id;
  vessel.sections.setActive(id);
  app.innerHTML = '';
  if (id === 'settings') {
    await renderSettings(app, () => switchView('feed'));
  } else {
    await renderBoard(app);
  }
  _activeView = null;
}

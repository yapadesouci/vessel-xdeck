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

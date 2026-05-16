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

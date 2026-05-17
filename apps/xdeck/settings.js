// apps/xdeck/settings.js
import { getSettings, setSettings } from './state.js';
import { fetchTimeline, ApiAuthError, ApiNotFoundError } from './api.js';
import { escHtml, escAttr } from './utils.js';

const DEFAULTS = {
  rapidApiKey: '',
  rapidApiHost: 'twitter-api45.p.rapidapi.com',
  refreshIntervalMinutes: 60,
};

const INTERVAL_OPTIONS = [
  { val: 5,    label: '5m' },
  { val: 15,   label: '15m' },
  { val: 30,   label: '30m' },
  { val: 60,   label: '1h' },
  { val: 360,  label: '6h' },
  { val: 1440, label: '24h' },
  { val: 0,    label: 'Off' },
];

const ICONS = {
  eye:    `<svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M1.5 8s2.5-5 6.5-5 6.5 5 6.5 5-2.5 5-6.5 5S1.5 8 1.5 8z" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2" stroke="currentColor" stroke-width="1.4"/></svg>`,
  eyeOff: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M1.5 8s2.5-5 6.5-5 6.5 5 6.5 5-2.5 5-6.5 5S1.5 8 1.5 8z" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2" stroke="currentColor" stroke-width="1.4"/><path d="M2 2l12 12" stroke="currentColor" stroke-width="1.4"/></svg>`,
  check:  `<svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M3 8.5L7 12.5L13 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  cross:  `<svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  spinner:`<svg width="12" height="12" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.8" stroke-dasharray="20 8" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 8 8" to="360 8 8" dur="0.8s" repeatCount="indefinite"/></circle></svg>`,
};

export async function render(container, onSave) {
  const stored = await getSettings();

  // Staged form state — committed on Save
  const staged = {
    key:      stored.rapidApiKey ?? '',
    host:     stored.rapidApiHost ?? DEFAULTS.rapidApiHost,
    interval: Number(stored.refreshIntervalMinutes) || DEFAULTS.refreshIntervalMinutes,
  };
  // Snapshot for dirty-checking + reset
  const initial = { ...staged };
  let testStatus = null; // null | 'testing' | { kind: 'ok' } | { kind: 'fail', label }
  let pwVisible  = false;
  let hostEditing = false;

  function isDirty() {
    return staged.key !== initial.key
        || staged.host !== initial.host
        || staged.interval !== initial.interval;
  }

  // Connection pill reflects: empty / saved-but-untested / verified
  function pillState() {
    if (!initial.key) return { cls: '', label: 'Not configured' };
    if (testStatus?.kind === 'ok')   return { cls: 'xd-conn-connected', label: 'Connected' };
    if (testStatus?.kind === 'fail') return { cls: 'xd-conn-invalid',   label: 'Invalid key' };
    return { cls: '', label: 'Configured' };
  }

  function paint() {
    const pill = pillState();
    const segHtml = INTERVAL_OPTIONS.map(o =>
      `<button type="button" data-val="${o.val}" ${o.val === staged.interval ? 'data-on="1"' : ''}>${o.label}</button>`
    ).join('');

    container.innerHTML = `
      <div class="xd-settings">
        <div class="xd-settings-header">
          <div class="xd-settings-title">Settings</div>
        </div>

        <div class="xd-settings-content">
          <!-- API connection -->
          <div class="xd-set-card">
            <div class="xd-set-card-header">
              <div class="xd-set-card-title">API connection</div>
              <div class="xd-set-card-sub">Required</div>
            </div>

            <div class="xd-set-field">
              <label class="xd-set-field-label" for="xd-set-key">RapidAPI key</label>
              <div class="xd-set-pw">
                <input class="xd-set-input" id="xd-set-key" type="${pwVisible ? 'text' : 'password'}"
                       value="${escAttr(staged.key)}" placeholder="Paste your key here" autocomplete="off" />
                <button type="button" class="xd-set-pw-toggle" id="xd-set-pw-toggle"
                        title="${pwVisible ? 'Hide key' : 'Show key'}" aria-label="Toggle key visibility">
                  ${pwVisible ? ICONS.eyeOff : ICONS.eye}
                </button>
              </div>
              <div class="xd-set-field-hint">Required to fetch tweets.</div>
            </div>

            <div class="xd-set-field">
              <label class="xd-set-field-label">
                RapidAPI host
                ${!hostEditing ? `<button type="button" class="xd-set-host-change" id="xd-set-host-edit">Change</button>` : ''}
              </label>
              ${hostEditing
                ? `<input class="xd-set-input" id="xd-set-host" type="text" value="${escAttr(staged.host)}" />`
                : `<div class="xd-set-host-display"><code>${escHtml(staged.host)}</code></div>`
              }
            </div>

            <div class="xd-set-row-actions">
              <button type="button" class="vs-btn vs-btn-soft vs-btn-sm" id="xd-set-test"
                      ${(!staged.key || testStatus === 'testing') ? 'disabled' : ''}>
                ${testStatus === 'testing' ? 'Testing…' : 'Test connection'}
              </button>
              ${_renderTestResult(testStatus)}
            </div>
          </div>

          <!-- Sync -->
          <div class="xd-set-card">
            <div class="xd-set-card-header">
              <div class="xd-set-card-title">Sync</div>
            </div>

            <div class="xd-set-field">
              <label class="xd-set-field-label">Auto-refresh interval</label>
              <div class="xd-set-segments" id="xd-set-interval">${segHtml}</div>
              <div class="xd-set-field-hint">How often each column checks for new tweets.</div>
            </div>
          </div>

          <!-- Footer -->
          <div class="xd-set-footer">
            <span class="xd-set-saved" id="xd-set-saved">${ICONS.check}<span>All changes saved</span></span>
            <button type="button" class="vs-btn vs-btn-primary vs-btn-sm" id="xd-set-save"
                    ${isDirty() ? '' : 'disabled'}>Save</button>
          </div>
        </div>
      </div>
    `;

    _wire(container);
  }

  function _renderTestResult(status) {
    if (!status || typeof status === 'string') return '';
    if (status.kind === 'ok')   return `<span class="xd-set-test-result xd-test-ok">${ICONS.check}Looks good</span>`;
    if (status.kind === 'fail') return `<span class="xd-set-test-result xd-test-fail">${ICONS.cross}${escHtml(status.label || 'Connection failed')}</span>`;
    return '';
  }

  function _wire(root) {
    // Key input
    root.querySelector('#xd-set-key').addEventListener('input', e => {
      staged.key = e.target.value;
      testStatus = null;          // invalidate test on edit
      _refreshButtons();
    });

    // Show/hide password
    root.querySelector('#xd-set-pw-toggle').addEventListener('click', () => {
      pwVisible = !pwVisible;
      paint();
      // Re-focus the input + put caret at end
      const inp = container.querySelector('#xd-set-key');
      inp?.focus();
      inp?.setSelectionRange(inp.value.length, inp.value.length);
    });

    // API host: Change button → reveal input
    root.querySelector('#xd-set-host-edit')?.addEventListener('click', () => {
      hostEditing = true;
      paint();
      container.querySelector('#xd-set-host')?.focus();
    });
    // API host input
    root.querySelector('#xd-set-host')?.addEventListener('input', e => {
      staged.host = e.target.value;
      testStatus = null;
      _refreshButtons();
    });

    // Test connection
    root.querySelector('#xd-set-test').addEventListener('click', async () => {
      if (!staged.key) return;
      testStatus = 'testing';
      paint();
      try {
        // Probe a stable, public account. Auth error → invalid key; anything
        // else (including 404) means the key/host are at least reachable.
        await fetchTimeline('twitter', {
          rapidApiKey: staged.key,
          rapidApiHost: staged.host,
        });
        testStatus = { kind: 'ok' };
      } catch (err) {
        if (err instanceof ApiAuthError) {
          testStatus = { kind: 'fail', label: 'Invalid API key' };
        } else if (err instanceof ApiNotFoundError) {
          // Account-not-found is fine — the API answered, so credentials work
          testStatus = { kind: 'ok' };
        } else {
          testStatus = { kind: 'fail', label: 'Could not reach API' };
        }
      }
      paint();
    });

    // Segmented interval picker
    root.querySelectorAll('#xd-set-interval button').forEach(btn => {
      btn.addEventListener('click', () => {
        staged.interval = Number(btn.dataset.val);
        root.querySelectorAll('#xd-set-interval button').forEach(b =>
          b.dataset.on = (b === btn ? '1' : '0')
        );
        _refreshButtons();
      });
    });

    // Save
    root.querySelector('#xd-set-save').addEventListener('click', async () => {
      const saveBtn = root.querySelector('#xd-set-save');
      saveBtn.disabled = true;
      try {
        await setSettings({
          rapidApiKey:            staged.key.trim(),
          rapidApiHost:           staged.host.trim() || DEFAULTS.rapidApiHost,
          refreshIntervalMinutes: Math.max(0, staged.interval | 0),
        });
        // Update snapshot so the form is "clean" again
        Object.assign(initial, staged);
        paint();
        // Flash "All changes saved" briefly
        const saved = container.querySelector('#xd-set-saved');
        saved?.classList.add('xd-show');
        setTimeout(() => saved?.classList.remove('xd-show'), 1800);
      } catch (err) {
        console.error('[xdeck] settings save failed:', err);
        saveBtn.disabled = false;
      }
    });

  }

  function _refreshButtons() {
    const dirty = isDirty();
    container.querySelector('#xd-set-save').disabled  = !dirty;
    container.querySelector('#xd-set-test').disabled  = (!staged.key || testStatus === 'testing');
  }

  paint();
}

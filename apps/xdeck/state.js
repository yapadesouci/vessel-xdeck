const COLS_KEY = 'xdeck:columns';
const SETTINGS_KEY = 'xdeck:settings';

const SETTINGS_DEFAULTS = {
  rapidApiKey: '',
  rapidApiHost: 'twitter-api45.p.rapidapi.com',
  refreshIntervalMinutes: 60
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

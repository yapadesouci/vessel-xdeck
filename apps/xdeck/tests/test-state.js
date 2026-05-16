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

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

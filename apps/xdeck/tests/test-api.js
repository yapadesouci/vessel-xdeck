import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTweet, ApiAuthError, ApiNotFoundError, ApiError, NetworkError } from '../api.js';

const rawTweet = {
  tweet_id: '123',
  text: 'Hello world',
  created_at: '2025-01-05T10:00:00Z',
  author: { name: 'Alice', screen_name: 'alice' },
  replies: 5,
  retweets: 10,
  favorites: 42
};

test('normalizeTweet maps all fields correctly', () => {
  const t = normalizeTweet(rawTweet);
  assert.equal(t.id, '123');
  assert.equal(t.text, 'Hello world');
  assert.equal(t.timestamp, '2025-01-05T10:00:00Z');
  assert.equal(t.authorName, 'Alice');
  assert.equal(t.authorHandle, 'alice');
  assert.equal(t.replies, 5);
  assert.equal(t.retweets, 10);
  assert.equal(t.likes, 42);
});

test('ApiAuthError is an Error', () => {
  const e = new ApiAuthError('bad key');
  assert.ok(e instanceof Error);
  assert.ok(e instanceof ApiAuthError);
});

test('ApiNotFoundError is an Error', () => {
  const e = new ApiNotFoundError('not found');
  assert.ok(e instanceof Error);
  assert.ok(e instanceof ApiNotFoundError);
});

test('ApiError is an Error', () => {
  assert.ok(new ApiError('oops') instanceof Error);
});

test('NetworkError is an Error', () => {
  assert.ok(new NetworkError('net') instanceof Error);
});


import test from 'node:test';
import assert from 'node:assert/strict';
import { appRoutes, getActiveTab, isPrimaryTab, primaryTabs, resolveRoute } from '../../src/app/routes.js';

test('defines the four planned primary mobile tabs in order', () => {
  assert.deepEqual(primaryTabs.map(tab => tab.id), ['home', 'library', 'ai', 'account']);
});

test('every route has a stable id and human-readable title', () => {
  for (const [id, route] of Object.entries(appRoutes)) {
    assert.equal(route.id, id);
    assert.equal(typeof route.title, 'string');
    assert.ok(route.title.length > 0);
  }
});

test('detail routes do not claim a primary tab', () => {
  assert.equal(getActiveTab('book-overview'), null);
  assert.equal(getActiveTab('editor'), null);
  assert.equal(getActiveTab('story-bible'), null);
});

test('primary routes resolve to their own active tab', () => {
  assert.equal(getActiveTab('home'), 'home');
  assert.equal(getActiveTab('library'), 'library');
  assert.equal(getActiveTab('ai'), 'ai');
  assert.equal(getActiveTab('account'), 'account');
  assert.equal(isPrimaryTab('library'), true);
  assert.equal(isPrimaryTab('editor'), false);
});

test('unknown route ids fall back to Home safely', () => {
  assert.equal(resolveRoute('not-a-route').id, 'home');
});

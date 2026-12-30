import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppState } from '../../src/app/app-state.js';

test('starts in loading state and publishes shared updates to subscribers', () => {
  const state = createAppState();
  const updates = [];
  const unsubscribe = state.subscribe(snapshot => updates.push(snapshot.status));
  assert.equal(state.getSnapshot().status, 'loading');
  state.setStatus('ready');
  assert.equal(Object.isFrozen(state.getSnapshot()), true);
  assert.equal(Object.isFrozen(state.getSnapshot().history), true);
  assert.equal(Object.isFrozen(state.getSnapshot().lifecycle), true);
  unsubscribe();
  state.setStatus('loading');
  assert.deepEqual(updates, ['ready']);
});

test('tracks navigation, lifecycle and recoverable errors', () => {
  const state = createAppState();
  state.setNavigation('library', ['home', 'library']);
  state.setLifecycle({ connection: 'offline', visibility: 'hidden' });
  state.setError(new Error('Screen crashed'));
  assert.equal(state.getSnapshot().status, 'error');
  assert.equal(state.getSnapshot().error.message, 'Screen crashed');
  assert.equal(state.getSnapshot().lifecycle.connection, 'offline');
  state.recover('home');
  assert.equal(state.getSnapshot().status, 'ready');
  assert.equal(state.getSnapshot().route, 'home');
  assert.equal(state.getSnapshot().error, null);
  assert.equal(state.getSnapshot().recoveryCount, 1);
});

test('rejects unknown application statuses', () => {
  const state = createAppState();
  assert.throws(() => state.setStatus('broken'), /Invalid application status/);
});

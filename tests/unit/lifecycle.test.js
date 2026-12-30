import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppState } from '../../src/app/app-state.js';
import { attachAppLifecycle } from '../../src/app/lifecycle.js';

function createEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    emit(type) {
      for (const listener of listeners.get(type) ?? []) listener();
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

test('tracks online/offline and visible/hidden lifecycle state', () => {
  const state = createAppState();
  const windowRef = Object.assign(createEventTarget(), { navigator: { onLine: true } });
  const documentRef = Object.assign(createEventTarget(), { visibilityState: 'visible' });
  const detach = attachAppLifecycle({ state, windowRef, documentRef });

  assert.equal(state.getSnapshot().lifecycle.connection, 'online');
  assert.equal(state.getSnapshot().lifecycle.visibility, 'visible');

  windowRef.navigator.onLine = false;
  windowRef.emit('offline');
  documentRef.visibilityState = 'hidden';
  documentRef.emit('visibilitychange');
  assert.equal(state.getSnapshot().lifecycle.connection, 'offline');
  assert.equal(state.getSnapshot().lifecycle.visibility, 'hidden');

  detach();
  assert.equal(windowRef.listenerCount('offline'), 0);
  assert.equal(documentRef.listenerCount('visibilitychange'), 0);
});

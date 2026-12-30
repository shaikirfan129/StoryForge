import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppState } from '../../src/app/app-state.js';
import { createModuleRegistry } from '../../src/app/module-registry.js';
import { createNavigationController } from '../../src/app/navigation.js';

function setup() {
  const registry = createModuleRegistry();
  registry.registerModule({
    id: 'core-shell', name: 'Core shell', version: '1.0.0',
    routes: [
      { id: 'home', title: 'Home', tab: 'home' },
      { id: 'library', title: 'Library', tab: 'library' },
      { id: 'book-overview', title: 'Book workspace', backTo: 'library' },
      { id: 'chapters', title: 'Chapters', backTo: 'book-overview' },
    ],
  });
  const state = createAppState();
  const navigation = createNavigationController({ registry, state, windowRef: null });
  navigation.start();
  return { registry, state, navigation };
}

test('navigates between registered routes and tracks detail history', () => {
  const { state, navigation } = setup();
  assert.equal(navigation.navigate('book-overview'), true);
  assert.equal(navigation.navigate('chapters'), true);
  assert.deepEqual(state.getSnapshot().history, ['home', 'book-overview', 'chapters']);
  assert.equal(state.getSnapshot().route, 'chapters');
});

test('primary tabs reset in-app detail history', () => {
  const { state, navigation } = setup();
  navigation.navigate('book-overview');
  navigation.navigate('library');
  assert.deepEqual(state.getSnapshot().history, ['library']);
  assert.equal(state.getSnapshot().route, 'library');
});

test('rejects unregistered routes and supports in-app recovery/back', () => {
  const { state, navigation } = setup();
  assert.equal(navigation.navigate('missing'), false);
  navigation.navigate('book-overview');
  assert.equal(navigation.back(), true);
  assert.equal(state.getSnapshot().route, 'home');
  navigation.recover('library');
  assert.equal(state.getSnapshot().history.length, 1);
  assert.equal(state.getSnapshot().route, 'library');
});

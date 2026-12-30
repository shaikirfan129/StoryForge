import test from 'node:test';
import assert from 'node:assert/strict';
import { createModuleRegistry } from '../../src/app/module-registry.js';

const coreModule = {
  id: 'core-shell',
  name: 'Core shell',
  version: '1.0.0',
  routes: [
    { id: 'home', title: 'Home', tab: 'home' },
    { id: 'library', title: 'Library', module: '03', screenOwner: 'module-03-library' },
  ],
};

test('registers routes and modules through one registry', () => {
  const registry = createModuleRegistry();
  registry.registerModule(coreModule);
  assert.equal(registry.getRoute('home').ownerModuleId, 'core-shell');
  assert.equal(registry.getModule('core-shell').version, '1.0.0');
  assert.deepEqual(registry.listRoutes().map(route => route.id), ['home', 'library']);
});

test('rejects duplicate module ids and competing route ids', () => {
  const registry = createModuleRegistry();
  registry.registerModule(coreModule);
  assert.throws(() => registry.registerModule(coreModule), /already registered/);
  assert.throws(() => registry.registerModule({
    id: 'other-module', name: 'Other', version: '1.0.0',
    routes: [{ id: 'home', title: 'Competing home' }],
  }), /Route already registered/);
});

test('feature modules can provide only screens they own', () => {
  const registry = createModuleRegistry();
  registry.registerModule(coreModule);
  const libraryScreen = () => '<h1>Library module screen</h1>';
  registry.registerModule({
    id: 'module-03-library',
    name: 'Library',
    version: '1.0.0',
    routes: [],
    screens: { library: libraryScreen },
  });
  assert.equal(registry.getScreen('library'), libraryScreen);
  assert.throws(() => registry.registerModule({
    id: 'module-04-book',
    name: 'Book workspace',
    version: '1.0.0',
    screens: { library: () => '' },
  }), /does not own/);
});

test('modules can register independent routes and screens atomically', () => {
  const registry = createModuleRegistry();
  registry.registerModule(coreModule);
  const screen = () => '<h1>Research</h1>';
  registry.registerModule({
    id: 'module-15-research',
    name: 'Research',
    version: '1.0.0',
    routes: [{ id: 'research-tools', title: 'Research tools' }],
    screens: { 'research-tools': screen },
  });
  assert.equal(registry.getRoute('research-tools').ownerModuleId, 'module-15-research');
  assert.equal(registry.getScreen('research-tools'), screen);
});

test('module cleanup removes its routes and registered screens without touching other modules', () => {
  const registry = createModuleRegistry();
  registry.registerModule(coreModule);
  const remove = registry.registerModule({
    id: 'module-15-research', name: 'Research', version: '1.0.0',
    routes: [{ id: 'research-tools', title: 'Research tools' }],
    screens: { 'research-tools': () => '<h1>Research</h1>' },
  });
  remove();
  assert.equal(registry.hasRoute('research-tools'), false);
  assert.equal(registry.hasRoute('home'), true);
});

test('registerScreen attaches a screen only after its owner module is registered', () => {
  const registry = createModuleRegistry();
  registry.registerModule(coreModule);
  assert.throws(() => registry.registerScreen('module-03-library', 'library', () => ''), /Module is not registered/);
  registry.registerModule({ id: 'module-03-library', name: 'Library', version: '1.0.0' });
  const renderer = () => '<h1>Library</h1>';
  const unregister = registry.registerScreen('module-03-library', 'library', renderer);
  assert.equal(registry.getScreen('library'), renderer);
  unregister();
  assert.equal(registry.getScreen('library'), null);
});

test('rejects duplicate routes inside a descriptor and delegated ownership claims', () => {
  const registry = createModuleRegistry();
  assert.throws(() => registry.registerModule({
    id: 'module-15-research', name: 'Research', version: '1.0.0',
    routes: [
      { id: 'research', title: 'Research' },
      { id: 'research', title: 'Duplicate research' },
    ],
  }), /Route already registered/);
  assert.throws(() => registry.registerModule({
    id: 'module-09-canon', name: 'Canon', version: '1.0.0',
    routes: [{ id: 'canon-tools', title: 'Canon tools', screenOwner: 'module-03-library' }],
  }), /cannot assign screen ownership/);
  assert.equal(registry.hasRoute('research'), false);
});

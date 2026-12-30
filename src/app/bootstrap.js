import { createAppState } from './app-state.js';
import { attachAppLifecycle } from './lifecycle.js';
import { createModuleRegistry } from './module-registry.js';
import { createNavigationController } from './navigation.js';
import { registerCoreRoutes } from './routes.js';
import { mountApplicationShell } from './shell.js';

const mountedRoots = new WeakMap();

export function bootstrap(root = document.querySelector('#app'), options = {}) {
  if (!root) throw new Error('StoryForge root element "#app" was not found.');
  const existing = mountedRoots.get(root);
  if (existing) return existing;

  const registry = createModuleRegistry();
  registerCoreRoutes(registry);

  const modules = options.modules ?? [];
  if (!Array.isArray(modules)) throw new TypeError('Bootstrap modules must be an array of module descriptors.');
  for (const moduleDescriptor of modules) registry.registerModule(moduleDescriptor);

  const state = createAppState();
  const navigation = createNavigationController({ registry, state, windowRef: options.windowRef ?? globalThis.window ?? null });
  const detachLifecycle = attachAppLifecycle({
    state,
    windowRef: options.windowRef ?? globalThis.window ?? null,
    documentRef: options.documentRef ?? globalThis.document ?? null,
  });

  navigation.start();
  const shell = mountApplicationShell(root, { registry, state, navigation });

  const runtime = Object.freeze({
    get status() { return state.getSnapshot().status; },
    registry,
    state,
    navigation,
    destroy() {
      shell.destroy();
      navigation.stop();
      detachLifecycle();
      mountedRoots.delete(root);
    },
  });
  mountedRoots.set(root, runtime);
  return runtime;
}

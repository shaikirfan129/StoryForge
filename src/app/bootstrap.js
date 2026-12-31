import { createStorageService, createApiKeyVault, migrateLegacyLocalStorage, migrateLegacyApiKey } from '../storage/index.js?v=20261231-startup-1';
import { createLibraryModule } from '../modules/library/library-module.js';
import { createBookOverviewModule } from '../modules/book-overview/book-overview-module.js';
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
  const state = createAppState();

  const storage = options.storage ?? createStorageService(options.storageOptions);
  const apiKeys = options.apiKeys ?? createApiKeyVault(options.apiKeyVaultOptions);

  let migration;
  if (options.migrateLegacyData === false) {
    migration = Promise.resolve({ migrated: false, skipped: 0, imported: {}, recovered: 0, warnings: [] });
  } else {
    try {
      migration = migrateLegacyLocalStorage({
        storage,
        storageRef: options.localStorageRef ?? globalThis.localStorage,
      }).catch(error => ({
        migrated: false,
        skipped: 0,
        imported: {},
        recovered: 0,
        warnings: [`Legacy migration could not complete: ${error.message}`],
      }));
    } catch (error) {
      migration = Promise.resolve({
        migrated: false,
        skipped: 0,
        imported: {},
        recovered: 0,
        warnings: [`Legacy migration could not start: ${error.message}`],
      });
    }
  }

  let apiKeyMigration;
  if (options.migrateLegacyData === false) {
    apiKeyMigration = Promise.resolve({ migrated: false, found: false, removedLegacyCopy: false });
  } else {
    apiKeyMigration = migrateLegacyApiKey({
      vault: apiKeys,
      indexedDBRef: options.indexedDBRef ?? globalThis.indexedDB,
    }).catch(error => ({
      migrated: false,
      found: false,
      removedLegacyCopy: false,
      warning: `Legacy API-key migration could not complete: ${error.message}`,
    }));
  }

  const library = options.libraryModule === false
    ? null
    : createLibraryModule({ storage, migration });
  const libraryReady = library ? null : Promise.resolve();

  if (library) registry.registerModule(library.descriptor);

  const bookOverview = library && options.bookOverviewModule !== false
    ? createBookOverviewModule({ storage, library, migration, libraryReady: libraryReady ?? Promise.resolve() })
    : null;

  if (bookOverview) registry.registerModule(bookOverview.descriptor);

  const modules = options.modules ?? [];
  if (!Array.isArray(modules)) throw new TypeError('Bootstrap modules must be an array of module descriptors.');
  for (const moduleDescriptor of modules) registry.registerModule(moduleDescriptor);

  const navigation = createNavigationController({
    registry,
    state,
    windowRef: options.windowRef ?? globalThis.window ?? null,
  });
  if (library) library.setNavigation(navigation);

  const detachLifecycle = attachAppLifecycle({
    state,
    windowRef: options.windowRef ?? globalThis.window ?? null,
    documentRef: options.documentRef ?? globalThis.document ?? null,
  });

  navigation.start();
  const shell = mountApplicationShell(root, {
    registry,
    state,
    navigation,
    interactions: [library, bookOverview].filter(Boolean),
  });

  const initializedLibrary = library ? library.initialize() : Promise.resolve();
  if (bookOverview) {
    // The overview waits for the library's saved selection and collection snapshot.
    void bookOverview.initializeWithLibrary?.(initializedLibrary);
    void initializedLibrary.then(() => bookOverview.initialize());
  }

  const runtime = Object.freeze({
    get status() { return state.getSnapshot().status; },
    registry,
    state,
    navigation,
    storage,
    apiKeys,
    migration,
    apiKeyMigration,
    library,
    bookOverview,
    destroy() {
      shell.destroy();
      bookOverview?.destroy();
      navigation.stop();
      detachLifecycle();
      void Promise.resolve(migration).finally(() => storage.close?.());
      void Promise.resolve(apiKeyMigration).finally(() => apiKeys.close?.());
      mountedRoots.delete(root);
    },
  });
  mountedRoots.set(root, runtime);
  return runtime;
}

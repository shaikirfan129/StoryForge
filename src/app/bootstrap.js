import { createStorageService, createApiKeyVault, migrateLegacyLocalStorage, migrateLegacyApiKey } from '../storage/index.js?v=20270102-module10-writing-activity-1';
import { createLibraryModule } from '../modules/library/library-module.js?v=20270102-module03-cover-upload-1';
import { createBookOverviewModule } from '../modules/book-overview/book-overview-module.js?v=20270102-module10-writing-activity-1';
import { createEditionManagementModule } from '../modules/edition-management/edition-management-module.js?v=20270102-module08-vihaan-ai-4';
import { createWritingModule } from '../modules/writing/writing-module.js?v=20270102-module09-audit-1';
import { createWritingActivityModule } from '../modules/writing-activity/writing-activity-module.js?v=20270102-module10-activity-dates-1';
import { createNotesModule } from '../modules/notes/notes-module.js?v=20270102-module11-notes-1';
import { createStoryBibleModule } from '../modules/story-bible/story-bible-module.js?v=20270102-module10-writing-activity-1';
import { createStoryBibleMaintenanceModule } from '../modules/story-bible/story-bible-maintenance-module.js?v=20270102-module09-audit-1';
import { createAIArchitecture } from '../ai/index.js?v=20270102-module09-audit-1';
import { createAppState } from './app-state.js';
import { attachAppLifecycle } from './lifecycle.js';
import { createModuleRegistry } from './module-registry.js';
import { createNavigationController } from './navigation.js';
import { registerCoreRoutes } from './routes.js?v=20270102-module10-writing-activity-1';
import { mountApplicationShell } from './shell.js?v=20270102-module03-cover-upload-1';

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
  if (library) registry.registerModule(library.descriptor);

  const editionManagement = library && options.editionManagementModule !== false
    ? createEditionManagementModule({ storage, library, migration })
    : null;
  if (editionManagement) registry.registerModule(editionManagement.descriptor);

  const writingActivity = library && editionManagement && options.writingActivityModule !== false
    ? createWritingActivityModule({ storage, library, editionManagement, appState: state, migration })
    : null;
  if (writingActivity) registry.registerModule(writingActivity.descriptor);

  const writing = library && editionManagement && options.writingModule !== false
    ? createWritingModule({ storage, library, editionManagement, activity: writingActivity, migration })
    : null;
  if (writing) registry.registerModule(writing.descriptor);

  const bookOverview = library && options.bookOverviewModule !== false
    ? createBookOverviewModule({ storage, library, editionManagement, appState: state, migration })
    : null;

  if (bookOverview) registry.registerModule(bookOverview.descriptor);

  const storyBible = library && options.storyBibleModule !== false
    ? createStoryBibleModule({ storage, library, migration })
    : null;
  if (storyBible) registry.registerModule(storyBible.descriptor);

  const notes = library && storyBible && options.notesModule !== false
    ? createNotesModule({ storage, library, appState: state, migration })
    : null;
  if (notes) registry.registerModule(notes.descriptor);

  // Module 08 creates the shared AI service boundary. It performs no network
  // request or model discovery during startup; providers are called on demand.
  const ai = options.aiArchitecture === false ? null : createAIArchitecture({
    storage, apiKeys, library, editionManagement, writing,
    fetchRef: options.fetchRef ?? globalThis.fetch,
    maxConcurrent: options.maxAIConcurrent ?? 2,
    openRouterOptions: options.openRouterOptions ?? {},
  });

  const storyBibleMaintenance = library && writing && storyBible && options.storyBibleMaintenanceModule !== false
    ? createStoryBibleMaintenanceModule({
      storage, library, editionManagement, writing, appState: state, vihaan: ai?.vihaan, migration,
    })
    : null;
  if (storyBibleMaintenance) registry.registerModule(storyBibleMaintenance.descriptor);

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
    interactions: [library, editionManagement, bookOverview, writing, writingActivity, storyBible, notes, storyBibleMaintenance].filter(Boolean),
  });

  const initializedLibrary = library ? library.initialize() : Promise.resolve();
  const initializedEditions = editionManagement
    ? initializedLibrary.then(() => editionManagement.initialize())
    : initializedLibrary;
  const initializedWritingActivity = writingActivity
    ? initializedEditions.then(() => writingActivity.initialize())
    : initializedEditions;
  const initializedWriting = writing
    ? initializedWritingActivity.then(() => writing.initialize())
    : initializedWritingActivity;
  const initializedBookOverview = bookOverview
    ? initializedEditions.then(() => bookOverview.initialize())
    : initializedEditions;
  const initializedStoryBible = storyBible
    ? initializedLibrary.then(() => storyBible.initialize())
    : initializedLibrary;
  const initializedNotes = notes ? initializedStoryBible.then(() => notes.initialize()) : initializedStoryBible;
  const initializedStoryBibleMaintenance = storyBibleMaintenance
    ? initializedWriting.then(() => storyBibleMaintenance.initialize())
    : initializedWriting;

  // Treat the full module initialization chain as startup, not just synchronous
  // shell mounting. A rejected database/edition/writing initializer must reach
  // the entry point so it can display a recoverable diagnostic instead of
  // leaving a deep-linked screen on its loading placeholder.
  const initialized = Promise.all([initializedWriting, initializedWritingActivity, initializedBookOverview, initializedStoryBible, initializedNotes, initializedStoryBibleMaintenance])
    .then(() => true)
    .catch(error => {
      state.setError(error);
      throw error;
    });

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
    editionManagement,
    bookOverview,
    writing,
    writingActivity,
    storyBible,
    notes,
    storyBibleMaintenance,
    ai,
    vihaan: ai?.vihaan ?? null,
    forge: ai?.forge ?? null,
    sfie: ai?.sfie ?? null,
    aiModels: ai?.models ?? null,
    initializedWriting,
    initialized,
    destroy() {
      shell.destroy();
      library?.destroy();
      ai?.destroy();
      bookOverview?.destroy();
      writing?.destroy();
      writingActivity?.destroy();
      storyBible?.destroy();
      notes?.destroy();
      storyBibleMaintenance?.destroy();
      editionManagement?.destroy();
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

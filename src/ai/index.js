import { createContextManager } from './context-manager.js?v=20270102-module08-vihaan-ai-4';
import { createForge } from './forge.js?v=20270102-module08-vihaan-ai-4';
import { createModelManager } from './model-manager.js?v=20270102-module08-vihaan-ai-4';
import { createOpenRouterAdapter } from './providers/openrouter.js?v=20270102-module08-vihaan-ai-4';
import { createPromptManager } from './prompt-manager.js?v=20270102-module09-story-bible-maintenance-1';
import { createSFIE } from './sfie.js?v=20270102-module08-vihaan-ai-4';
import { createVihaan } from './vihaan.js?v=20270102-module08-vihaan-ai-4';

function createProviderRegistry() {
  const adapters = new Map();
  return Object.freeze({
    register(adapter) {
      if (!adapter || typeof adapter.id !== 'string' || !/^[a-z][a-z0-9-]{1,63}$/.test(adapter.id)) {
        throw new TypeError('Provider adapters require a lowercase provider id.');
      }
      if (typeof adapter.complete !== 'function' || typeof adapter.stream !== 'function' ||
          typeof adapter.listModels !== 'function') {
        throw new TypeError('Provider adapters must implement listModels, complete and stream.');
      }
      if (adapters.has(adapter.id)) throw new Error('AI provider already registered: ' + adapter.id);
      adapters.set(adapter.id, adapter);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        if (adapters.get(adapter.id) === adapter) adapters.delete(adapter.id);
      };
    },
    get: id => adapters.get(id) ?? null,
    list: () => [...adapters.values()].map(adapter => ({ id: adapter.id, name: adapter.name ?? adapter.id })),
  });
}

export function createAIArchitecture({
  storage,
  apiKeys,
  library = null,
  editionManagement = null,
  writing = null,
  fetchRef = globalThis.fetch,
  maxConcurrent = 2,
  openRouterOptions = {},
} = {}) {
  if (!storage?.repository || typeof storage.getMetadata !== 'function' ||
      typeof storage.setMetadata !== 'function') {
    throw new TypeError('Module 08 requires the Module 02 storage service.');
  }
  if (!apiKeys || typeof apiKeys.get !== 'function') {
    throw new TypeError('Module 08 requires the Module 02 encrypted API-key vault.');
  }

  const providers = createProviderRegistry();
  const unregisterOpenRouter = providers.register(createOpenRouterAdapter({
    ...openRouterOptions,
    apiKeys,
    fetchRef,
  }));
  const models = createModelManager({ storage, providers });
  const context = createContextManager({ storage, library, editionManagement, writing });
  const sfie = createSFIE({ contextManager: context });
  const prompts = createPromptManager();
  const forge = createForge({ providers, modelManager: models, maxConcurrent });
  const vihaan = createVihaan({ sfie, promptManager: prompts, forge });
  let destroyed = false;

  return Object.freeze({
    vihaan,
    forge,
    sfie,
    context,
    models,
    prompts,
    listProviders: providers.list,
    registerProvider: adapter => {
      if (destroyed) throw new Error('The AI architecture has been destroyed.');
      return providers.register(adapter);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      forge.cancelAll();
      unregisterOpenRouter();
      models.clearCache();
    },
  });
}

export { AIArchitectureError } from './errors.js?v=20270102-module08-vihaan-ai-4';
export { estimateTokens, createTokenBudget } from './token-manager.js?v=20270102-module08-vihaan-ai-4';
export { createContextManager } from './context-manager.js?v=20270102-module08-vihaan-ai-4';
export { createForge } from './forge.js?v=20270102-module08-vihaan-ai-4';
export { createModelManager } from './model-manager.js?v=20270102-module08-vihaan-ai-4';
export { createOpenRouterAdapter } from './providers/openrouter.js?v=20270102-module08-vihaan-ai-4';
export { createPromptManager } from './prompt-manager.js?v=20270102-module09-story-bible-maintenance-1';
export { createSFIE } from './sfie.js?v=20270102-module08-vihaan-ai-4';
export { createVihaan } from './vihaan.js?v=20270102-module08-vihaan-ai-4';

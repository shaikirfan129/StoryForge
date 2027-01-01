import { AIArchitectureError } from './errors.js?v=20270102-module08-vihaan-ai-4';

const DEFAULT_PROVIDER = 'openrouter';
const MODEL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,239}$/;

function validateModelId(value) {
  if (typeof value !== 'string' || !MODEL_ID_PATTERN.test(value)) {
    throw new TypeError('Model id must be a non-empty provider model identifier.');
  }
  return value;
}

export function createModelManager({ storage, providers } = {}) {
  const selectionCache = new Map();
  const catalogCache = new Map();

  async function getSelection(provider = DEFAULT_PROVIDER) {
    if (selectionCache.has(provider)) return selectionCache.get(provider);
    const saved = await storage.getMetadata('ai.model-selection.' + provider).catch(() => null);
    const selection = Object.freeze({
      provider,
      modelId: saved?.modelId ?? null,
      fallbackModelIds: Array.isArray(saved?.fallbackModelIds) ? [...saved.fallbackModelIds] : [],
      updatedAt: saved?.updatedAt ?? null,
    });
    selectionCache.set(provider, selection);
    return selection;
  }

  async function setSelection({ provider = DEFAULT_PROVIDER, modelId, fallbackModelIds = [] } = {}) {
    if (typeof provider !== 'string' || !/^[a-z][a-z0-9-]{1,63}$/.test(provider)) {
      throw new TypeError('Provider id must be a lowercase slug.');
    }
    validateModelId(modelId);
    if (!Array.isArray(fallbackModelIds)) throw new TypeError('Fallback models must be an array.');
    const fallbacks = [...new Set(fallbackModelIds.map(validateModelId).filter(id => id !== modelId))].slice(0, 5);
    const selection = Object.freeze({
      provider,
      modelId,
      fallbackModelIds: fallbacks,
      updatedAt: new Date().toISOString(),
    });
    await storage.setMetadata('ai.model-selection.' + provider, {
      modelId, fallbackModelIds: fallbacks, updatedAt: selection.updatedAt,
    });
    selectionCache.set(provider, selection);
    return selection;
  }

  async function resolveCandidates({ provider = DEFAULT_PROVIDER, modelId = null } = {}) {
    const selection = await getSelection(provider);
    const preferred = modelId ? validateModelId(modelId) : selection.modelId;
    if (!preferred) {
      throw new AIArchitectureError('Choose an AI model in Vihaan’s model settings before sending a request.', {
        code: 'MODEL_NOT_SELECTED', provider,
      });
    }
    const fallbacks = selection.fallbackModelIds.map(validateModelId);
    return [...new Set([preferred, ...fallbacks])];
  }

  async function listModels({ provider = DEFAULT_PROVIDER, refresh = false } = {}) {
    if (!refresh && catalogCache.has(provider)) return catalogCache.get(provider);
    const saved = !refresh
      ? await storage.getMetadata('ai.model-catalog.' + provider).catch(() => null)
      : null;
    if (Array.isArray(saved) && saved.length) {
      catalogCache.set(provider, saved);
      return saved;
    }
    const adapter = providers?.get(provider);
    if (!adapter?.listModels) throw new AIArchitectureError('The selected AI provider does not expose a model catalogue.', {
      code: 'MODEL_CATALOG_UNAVAILABLE', provider,
    });
    const models = await adapter.listModels();
    const safeModels = models.map(model => ({
      id: validateModelId(model.id),
      name: String(model.name ?? model.id),
      contextLength: Number(model.contextLength) || null,
      description: String(model.description ?? ''),
      pricing: model.pricing ?? null,
    }));
    catalogCache.set(provider, safeModels);
    await storage.setMetadata('ai.model-catalog.' + provider, safeModels);
    return safeModels;
  }

  async function getCachedModelDetails(provider, modelId) {
    let models = catalogCache.get(provider);
    if (!models) {
      const saved = await storage.getMetadata('ai.model-catalog.' + provider).catch(() => null);
      models = Array.isArray(saved) ? saved : [];
      if (models.length) catalogCache.set(provider, models);
    }
    return models.find(model => model.id === modelId) ?? null;
  }

  async function getModelDetails(provider, modelId) {
    const models = await listModels({ provider });
    return models.find(model => model.id === modelId) ?? null;
  }

  return Object.freeze({
    getSelection,
    setSelection,
    resolveCandidates,
    listModels,
    getModelDetails,
    getCachedModelDetails,
    clearCache() { selectionCache.clear(); catalogCache.clear(); },
  });
}

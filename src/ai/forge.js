import { AIArchitectureError, normaliseAIError } from './errors.js?v=20270102-module08-vihaan-ai-4';
import { createTokenBudget, estimateTokens } from './token-manager.js?v=20270102-module08-vihaan-ai-4';

function requestId() {
  return globalThis.crypto?.randomUUID?.() ?? ('sf-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new TypeError('Forge requires at least one prompt message.');
  }
  for (const message of messages) {
    if (!message || !['system', 'user', 'assistant'].includes(message.role)) {
      throw new TypeError('Forge messages must use system, user or assistant roles.');
    }
    if (typeof message.content !== 'string' && !Array.isArray(message.content)) {
      throw new TypeError('Forge message content must be text or provider content parts.');
    }
  }
}

function notify(callback, event) {
  if (typeof callback !== 'function') return;
  try { callback(Object.freeze(event)); } catch {}
}

function createRequestManager(maxConcurrent = 2) {
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) {
    throw new RangeError('The maximum number of concurrent AI requests must be a positive integer.');
  }
  const active = new Map();

  function begin(externalSignal) {
    if (active.size >= maxConcurrent) {
      throw new AIArchitectureError('Vihaan is already handling the maximum number of requests. Try again when one finishes.', {
        code: 'REQUEST_LIMIT_REACHED',
      });
    }
    const controller = new AbortController();
    const id = requestId();
    const relayAbort = () => controller.abort(externalSignal?.reason);
    if (externalSignal?.aborted) relayAbort();
    else externalSignal?.addEventListener?.('abort', relayAbort, { once: true });
    active.set(id, controller);
    return {
      id,
      signal: controller.signal,
      release() {
        externalSignal?.removeEventListener?.('abort', relayAbort);
        active.delete(id);
      },
    };
  }

  return Object.freeze({
    begin,
    cancel(id) {
      const controller = active.get(id);
      if (!controller) return false;
      controller.abort();
      return true;
    },
    cancelAll() {
      for (const controller of active.values()) controller.abort();
      active.clear();
    },
    get activeCount() { return active.size; },
  });
}

export function createForge({ providers, modelManager, maxConcurrent = 2 } = {}) {
  if (!providers?.get || !modelManager?.resolveCandidates) {
    throw new TypeError('Forge requires the provider registry and model manager.');
  }
  const requests = createRequestManager(maxConcurrent);

  async function budgetFor(provider, model, messages, maxTokens) {
    const details = await modelManager.getCachedModelDetails?.(provider, model);
    return createTokenBudget(messages, {
      maxOutputTokens: maxTokens,
      contextLimit: details?.contextLength ?? undefined,
    });
  }

  async function request({
    messages,
    provider = 'openrouter',
    model = null,
    maxTokens,
    temperature,
    topP,
    signal,
    onEvent,
  } = {}) {
    validateMessages(messages);
    const adapter = providers.get(provider);
    if (!adapter?.complete) throw new AIArchitectureError('The requested AI provider is not registered.', {
      code: 'PROVIDER_NOT_REGISTERED', provider,
    });
    const candidates = await modelManager.resolveCandidates({ provider, modelId: model });
    const task = requests.begin(signal);
    notify(onEvent, { type: 'request:start', requestId: task.id, provider });
    try {
      let lastError = null;
      for (let index = 0; index < candidates.length; index += 1) {
        const candidate = candidates[index];
        if (task.signal.aborted) throw new AIArchitectureError('The AI request was cancelled.', {
          code: 'REQUEST_CANCELLED', provider,
        });
        const tokenBudget = await budgetFor(provider, candidate, messages, maxTokens);
        notify(onEvent, { type: 'model:attempt', requestId: task.id, provider, model: candidate, attempt: index + 1 });
        try {
          const result = await adapter.complete({
            model: candidate,
            messages,
            maxTokens: tokenBudget.maxOutputTokens,
            temperature,
            topP,
            signal: task.signal,
          });
          const estimatedCompletionTokens = estimateTokens(result.content);
          const usage = result.usage ?? {
            prompt_tokens: tokenBudget.estimatedInputTokens,
            completion_tokens: estimatedCompletionTokens,
            total_tokens: tokenBudget.estimatedInputTokens + estimatedCompletionTokens,
            estimated: true,
          };
          const response = Object.freeze({
            ...result,
            content: String(result.content ?? ''),
            provider,
            model: result.model ?? candidate,
            usage,
            tokenBudget,
            requestId: task.id,
            attempts: index + 1,
          });
          notify(onEvent, { type: 'request:complete', requestId: task.id, provider, model: response.model, usage });
          return response;
        } catch (error) {
          lastError = normaliseAIError(error, provider);
          notify(onEvent, { type: 'request:attempt-error', requestId: task.id, provider, model: candidate, code: lastError.code });
          if (!lastError.retryable || index === candidates.length - 1) throw lastError;
        }
      }
      throw lastError ?? new AIArchitectureError('No AI model candidate was available.');
    } catch (error) {
      const failure = normaliseAIError(error, provider);
      notify(onEvent, { type: 'request:error', requestId: task.id, provider, code: failure.code });
      throw failure;
    } finally {
      task.release();
    }
  }

  async function* stream({
    messages,
    provider = 'openrouter',
    model = null,
    maxTokens,
    temperature,
    topP,
    signal,
    onEvent,
  } = {}) {
    validateMessages(messages);
    const adapter = providers.get(provider);
    if (!adapter?.stream) throw new AIArchitectureError('The requested provider does not support streaming.', {
      code: 'STREAM_UNSUPPORTED', provider,
    });
    const candidates = await modelManager.resolveCandidates({ provider, modelId: model });
    const task = requests.begin(signal);
    notify(onEvent, { type: 'request:start', requestId: task.id, provider, streaming: true });
    let emittedText = false;
    try {
      let lastError = null;
      for (let index = 0; index < candidates.length; index += 1) {
        const candidate = candidates[index];
        if (task.signal.aborted) throw new AIArchitectureError('The AI request was cancelled.', {
          code: 'REQUEST_CANCELLED', provider,
        });
        const tokenBudget = await budgetFor(provider, candidate, messages, maxTokens);
        notify(onEvent, { type: 'model:attempt', requestId: task.id, provider, model: candidate, attempt: index + 1 });
        try {
          let content = '';
          let final = null;
          for await (const event of adapter.stream({
            model: candidate,
            messages,
            maxTokens: tokenBudget.maxOutputTokens,
            temperature,
            topP,
            signal: task.signal,
          })) {
            if (event.type === 'delta' && event.text) {
              emittedText = true;
              content += event.text;
              notify(onEvent, { type: 'request:delta', requestId: task.id, provider, model: candidate });
              yield { ...event, requestId: task.id, provider, model: candidate };
            } else if (event.type === 'done') {
              final = event;
            }
          }
          const estimatedCompletionTokens = estimateTokens(content);
          const usage = final?.usage ?? {
            prompt_tokens: tokenBudget.estimatedInputTokens,
            completion_tokens: estimatedCompletionTokens,
            total_tokens: tokenBudget.estimatedInputTokens + estimatedCompletionTokens,
            estimated: true,
          };
          const result = {
            type: 'done', requestId: task.id, provider,
            model: final?.model ?? candidate, id: final?.id ?? null,
            content, usage, tokenBudget, attempts: index + 1,
          };
          notify(onEvent, { type: 'request:complete', requestId: task.id, provider, model: result.model, usage });
          yield result;
          return;
        } catch (error) {
          lastError = normaliseAIError(error, provider);
          if (emittedText || !lastError.retryable || index === candidates.length - 1) throw lastError;
        }
      }
      throw lastError ?? new AIArchitectureError('No AI model candidate was available.');
    } catch (error) {
      const failure = normaliseAIError(error, provider);
      notify(onEvent, { type: 'request:error', requestId: task.id, provider, code: failure.code });
      throw failure;
    } finally {
      task.release();
    }
  }

  return Object.freeze({
    request,
    stream,
    cancel: id => requests.cancel(id),
    cancelAll: () => requests.cancelAll(),
    get activeRequestCount() { return requests.activeCount; },
  });
}

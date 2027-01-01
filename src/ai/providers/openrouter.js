import { AIArchitectureError } from '../errors.js?v=20270102-module08-vihaan-ai-3';

const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1';

function contentText(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.map(part => typeof part === 'string' ? part : (part?.text ?? '')).join('');
  }
  return '';
}

async function responseError(response, provider = 'openrouter') {
  let detail = '';
  try {
    const payload = await response.json();
    detail = payload?.error?.message ?? payload?.message ?? '';
  } catch {
    try { detail = await response.text(); } catch {}
  }
  const status = response.status;
  const message = String(detail || ('Provider returned HTTP ' + status + '.')).slice(0, 600);
  return new AIArchitectureError(message, {
    code: status === 401 || status === 403 ? 'PROVIDER_AUTH_FAILED'
      : status === 429 ? 'PROVIDER_RATE_LIMITED'
        : status >= 500 ? 'PROVIDER_UNAVAILABLE' : 'PROVIDER_REQUEST_FAILED',
    provider,
    status,
    retryable: status === 408 || status === 409 || status === 429 || status >= 500,
  });
}

function parseModel(model) {
  return {
    id: model.id,
    name: model.name ?? model.id,
    contextLength: Number(model.context_length) || null,
    description: model.description ?? '',
    pricing: model.pricing ?? null,
  };
}

export function createOpenRouterAdapter({
  apiKeys,
  fetchRef = globalThis.fetch,
  baseUrl = DEFAULT_BASE_URL,
  siteUrl = null,
  appName = 'StoryForge',
} = {}) {
  if (!apiKeys || typeof apiKeys.get !== 'function') {
    throw new TypeError('OpenRouter requires the encrypted Module 02 API-key vault.');
  }

  const endpoint = baseUrl.replace(/\/$/, '');

  async function authorisedRequest(path, payload, signal) {
    if (typeof fetchRef !== 'function') {
      throw new AIArchitectureError('This browser does not provide the Fetch API.', { code: 'FETCH_UNAVAILABLE', provider: 'openrouter' });
    }
    const key = await apiKeys.get('openrouter');
    if (!key) {
      throw new AIArchitectureError('Add your OpenRouter API key in StoryForge settings before using Vihaan.', {
        code: 'MISSING_API_KEY', provider: 'openrouter',
      });
    }
    let response;
    try {
      response = await fetchRef(endpoint + path, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
          ...(siteUrl ? { 'HTTP-Referer': siteUrl } : {}),
          'X-Title': appName,
        },
        body: JSON.stringify(payload),
        signal,
      });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      throw new AIArchitectureError('Could not reach OpenRouter. Check the network connection and try again.', {
        code: 'NETWORK_ERROR', provider: 'openrouter', retryable: true, cause: error,
      });
    }
    if (!response.ok) throw await responseError(response);
    return response;
  }

  async function listModels() {
    if (typeof fetchRef !== 'function') {
      throw new AIArchitectureError('This browser does not provide the Fetch API.', { code: 'FETCH_UNAVAILABLE', provider: 'openrouter' });
    }
    let response;
    try {
      response = await fetchRef(endpoint + '/models', { method: 'GET', headers: { 'X-Title': appName } });
    } catch (error) {
      throw new AIArchitectureError('Could not load the OpenRouter model catalogue.', {
        code: 'MODEL_CATALOG_NETWORK_ERROR', provider: 'openrouter', retryable: true, cause: error,
      });
    }
    if (!response.ok) throw await responseError(response);
    const payload = await response.json();
    return Array.isArray(payload.data) ? payload.data.map(parseModel).filter(model => model.id) : [];
  }

  async function complete({ model, messages, maxTokens, temperature, topP, signal } = {}) {
    const response = await authorisedRequest('/chat/completions', {
      model,
      messages,
      max_tokens: maxTokens,
      ...(Number.isFinite(temperature) ? { temperature } : {}),
      ...(Number.isFinite(topP) ? { top_p: topP } : {}),
      stream: false,
    }, signal);
    let payload;
    try { payload = await response.json(); }
    catch (error) {
      throw new AIArchitectureError('OpenRouter returned an unreadable response.', {
        code: 'INVALID_PROVIDER_RESPONSE', provider: 'openrouter', cause: error,
      });
    }
    const choice = payload.choices?.[0];
    if (!choice) throw new AIArchitectureError('OpenRouter returned no completion choices.', {
      code: 'EMPTY_PROVIDER_RESPONSE', provider: 'openrouter',
    });
    return {
      id: payload.id ?? null,
      model: payload.model ?? model,
      content: contentText(choice.message?.content),
      finishReason: choice.finish_reason ?? null,
      usage: payload.usage ?? null,
    };
  }

  async function* stream({ model, messages, maxTokens, temperature, topP, signal } = {}) {
    const response = await authorisedRequest('/chat/completions', {
      model,
      messages,
      max_tokens: maxTokens,
      ...(Number.isFinite(temperature) ? { temperature } : {}),
      ...(Number.isFinite(topP) ? { top_p: topP } : {}),
      stream: true,
      stream_options: { include_usage: true },
    }, signal);

    if (!response.body?.getReader) {
      throw new AIArchitectureError('This browser cannot read a streaming response body.', {
        code: 'STREAM_UNSUPPORTED', provider: 'openrouter',
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let usage = null;
    let responseId = null;
    let responseModel = model;
    let finished = false;

    function* processLine(line) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) return;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') {
        if (data === '[DONE]') finished = true;
        return;
      }
      let payload;
      try { payload = JSON.parse(data); }
      catch { return; }
      if (payload.error) {
        throw new AIArchitectureError(String(payload.error.message ?? 'Streaming provider error.').slice(0, 600), {
          code: 'PROVIDER_STREAM_ERROR', provider: 'openrouter',
          status: Number(payload.error.code) || null,
          retryable: Number(payload.error.code) === 429 || Number(payload.error.code) >= 500,
        });
      }
      responseId = payload.id ?? responseId;
      responseModel = payload.model ?? responseModel;
      usage = payload.usage ?? usage;
      const delta = contentText(payload.choices?.[0]?.delta?.content);
      if (delta) yield { type: 'delta', text: delta };
    }

    try {
      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          for (const event of processLine(line)) yield event;
          if (finished) break;
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const event of processLine(buffer)) yield event;
      }
      yield { type: 'done', id: responseId, model: responseModel, usage };
    } catch (error) {
      if (error instanceof AIArchitectureError) throw error;
      if (error?.name === 'AbortError') throw error;
      throw new AIArchitectureError('The OpenRouter stream was interrupted.', {
        code: 'STREAM_INTERRUPTED', provider: 'openrouter', retryable: true, cause: error,
      });
    } finally {
      try { reader.releaseLock(); } catch {}
    }
  }

  return Object.freeze({
    id: 'openrouter',
    name: 'OpenRouter',
    listModels,
    complete,
    stream,
  });
}

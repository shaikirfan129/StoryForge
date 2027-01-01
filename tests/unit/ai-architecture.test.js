import test from 'node:test';
import assert from 'node:assert/strict';
import { createAIArchitecture, AIArchitectureError, estimateTokens } from '../../src/ai/index.js';

function fixtureStorage() {
  const records = {
    books: [
      { id: 'book-a', title: 'The Cartographer', author: 'A. Writer', description: 'A city of maps.' },
      { id: 'book-b', title: 'Other Story', title: 'Other Story' },
    ],
    editions: [
      { id: 'edition-a', bookId: 'book-a', title: 'Standard', language: 'English' },
      { id: 'edition-b', bookId: 'book-b', title: 'Standard' },
    ],
    chapters: [
      { id: 'chapter-a', bookId: 'book-a', editionId: 'edition-a', title: 'The First Map', content: 'Mira opened the old atlas.' },
      { id: 'chapter-b', bookId: 'book-b', editionId: 'edition-b', title: 'Other Chapter', content: 'Private manuscript from another book.' },
    ],
    storyBible: [
      {
        id: 'mira', bookId: 'book-a', section: 'characters', title: 'Mira Khan',
        description: 'A careful cartographer who maps hidden streets.',
        tags: ['protagonist', 'cartographer'], canonStatus: 'canon',
        structuredFields: { Role: 'Mapmaker' }, relationships: [], references: [], evidence: [],
      },
      {
        id: 'aster', bookId: 'book-a', section: 'locations', title: 'Aster City',
        description: 'A city with shifting streets.', tags: ['city'], canonStatus: 'canon',
        structuredFields: {}, relationships: [], references: [], evidence: [],
      },
      {
        id: 'other', bookId: 'book-b', section: 'characters', title: 'Private Character',
        description: 'Must never enter book A context.', tags: [], canonStatus: 'canon',
        structuredFields: {}, relationships: [], references: [], evidence: [],
      },
    ],
  };
  const metadata = new Map();
  const repositories = Object.fromEntries(Object.entries(records).map(([name, initial]) => {
    const store = new Map(initial.map(record => [record.id, structuredClone(record)]));
    return [name, {
      get: async id => structuredClone(store.get(id) ?? null),
      getAll: async () => [...store.values()].map(record => structuredClone(record)),
      put: async record => { store.set(record.id, structuredClone(record)); },
      delete: async id => store.delete(id),
    }];
  }));
  return {
    metadata,
    repository(name) {
      if (!repositories[name]) throw new TypeError('Unknown test repository: ' + name);
      return repositories[name];
    },
    async getMetadata(key) { return structuredClone(metadata.get(key) ?? null); },
    async setMetadata(key, value) { metadata.set(key, structuredClone(value)); return value; },
  };
}

function createArchitecture({ fetchRef, key = 'test-openrouter-key', maxConcurrent = 2 } = {}) {
  const storage = fixtureStorage();
  const apiKeys = { get: async provider => provider === 'openrouter' ? key : null };
  const architecture = createAIArchitecture({ storage, apiKeys, fetchRef, maxConcurrent });
  return { storage, architecture };
}

function openRouterSuccess(content = 'A useful answer.') {
  return new Response(JSON.stringify({
    id: 'completion-1',
    model: 'openai/test-model',
    choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 40, completion_tokens: 12, total_tokens: 52 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

test('context includes only the selected book, its edition, chapter and Story Bible entries', async () => {
  const { architecture } = createArchitecture();
  const context = await architecture.context.load({
    bookId: 'book-a', editionId: 'edition-a', chapterId: 'chapter-a',
  });
  assert.equal(context.book.title, 'The Cartographer');
  assert.equal(context.edition.title, 'Standard');
  assert.equal(context.chapter.content, 'Mira opened the old atlas.');
  assert.deepEqual(context.storyBible.map(entry => entry.id), ['mira', 'aster']);
  assert.equal(JSON.stringify(context).includes('Private Character'), false);
  assert.equal(JSON.stringify(context).includes('Private manuscript'), false);
  architecture.destroy();
});

test('context rejects a chapter belonging to another book or edition', async () => {
  const { architecture } = createArchitecture();
  await assert.rejects(
    architecture.context.load({ bookId: 'book-a', editionId: 'edition-a', chapterId: 'chapter-b' }),
    /does not belong to this book/,
  );
  architecture.destroy();
});

test('SFIE ranks relevant canon entries and Prompt Manager builds the shared Vihaan prompt', async () => {
  const { architecture } = createArchitecture();
  const result = await architecture.sfie.retrieve({
    bookId: 'book-a', editionId: 'edition-a', chapterId: 'chapter-a',
    message: 'How does Mira the cartographer navigate the city?',
  });
  assert.equal(result.context.storyBible[0].id, 'mira');
  assert.equal(result.retrieval.included, 2);

  const messages = architecture.prompts.build({
    template: 'canon-check',
    message: 'Check this scene against canon.',
    context: result.context,
  });
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /You are Vihaan/);
  assert.match(messages[1].content, /STORYFORGE REFERENCE CONTEXT/);
  assert.match(messages[1].content, /Mira Khan/);
  assert.throws(() => architecture.prompts.build({ template: 'unknown', message: 'Hello' }), /Unknown Vihaan prompt template/);
  architecture.destroy();
});

test('Vihaan sends context-aware requests through Forge and the encrypted OpenRouter key boundary', async () => {
  let requestOptions;
  const fetchRef = async (url, options) => {
    requestOptions = { url, options };
    return openRouterSuccess('Mira follows the old map.');
  };
  const { storage, architecture } = createArchitecture({ fetchRef });
  await architecture.models.setSelection({ provider: 'openrouter', modelId: 'openai/test-model' });

  const result = await architecture.vihaan.assist({
    message: 'Continue the scene.',
    template: 'continue-chapter',
    bookId: 'book-a', editionId: 'edition-a', chapterId: 'chapter-a',
  });
  assert.equal(result.content, 'Mira follows the old map.');
  assert.equal(result.contextSelection.bookId, 'book-a');
  assert.equal(result.provider, 'openrouter');
  assert.equal(requestOptions.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(requestOptions.options.headers.Authorization, 'Bearer test-openrouter-key');
  const body = JSON.parse(requestOptions.options.body);
  assert.equal(body.model, 'openai/test-model');
  assert.match(body.messages[1].content, /Mira Khan/);
  assert.equal([...storage.metadata.values()].some(value => JSON.stringify(value).includes('test-openrouter-key')), false);
  architecture.destroy();
});

test('OpenRouter model discovery is dynamic and model choices persist as metadata', async () => {
  const fetchRef = async () => new Response(JSON.stringify({
    data: [{ id: 'openai/test-model', name: 'Test Model', context_length: 64000, pricing: { prompt: '0' } }],
  }), { status: 200, headers: { 'content-type': 'application/json' } });
  const { storage, architecture } = createArchitecture({ fetchRef });
  const models = await architecture.models.listModels({ provider: 'openrouter', refresh: true });
  assert.equal(models[0].contextLength, 64000);
  await architecture.models.setSelection({
    provider: 'openrouter', modelId: 'openai/test-model', fallbackModelIds: ['openai/fallback'],
  });
  const saved = await architecture.models.getSelection('openrouter');
  assert.equal(saved.modelId, 'openai/test-model');
  assert.deepEqual(saved.fallbackModelIds, ['openai/fallback']);
  assert.equal([...storage.metadata.keys()].some(key => key.includes('conversation')), false);
  architecture.destroy();
});

test('Forge streams SSE deltas and returns the final provider usage', async () => {
  const sse = [
    'data: {"id":"stream-1","model":"openai/test-model","choices":[{"delta":{"content":"Hello "}}]}',
    'data: {"id":"stream-1","model":"openai/test-model","choices":[{"delta":{"content":"writer."}}]}',
    'data: {"id":"stream-1","model":"openai/test-model","choices":[],"usage":{"prompt_tokens":5,"completion_tokens":2,"total_tokens":7}}',
    'data: [DONE]',
    '',
  ].join('\n');
  const fetchRef = async () => new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const { architecture } = createArchitecture({ fetchRef });
  await architecture.models.setSelection({ provider: 'openrouter', modelId: 'openai/test-model' });

  const events = [];
  for await (const event of architecture.forge.stream({
    messages: [{ role: 'user', content: 'Write a greeting.' }],
    onEvent: event => events.push(event.type),
  })) events.push(event);
  const deltas = events.filter(item => typeof item === 'object' && item.type === 'delta').map(item => item.text);
  const done = events.find(item => typeof item === 'object' && item.type === 'done');
  assert.deepEqual(deltas, ['Hello ', 'writer.']);
  assert.equal(done.content, 'Hello writer.');
  assert.equal(done.usage.total_tokens, 7);
  assert.ok(events.includes('request:complete'));
  architecture.destroy();
});

test('Forge uses configured fallback models only after retryable provider errors', async () => {
  const { architecture } = createArchitecture();
  const attempts = [];
  architecture.registerProvider({
    id: 'fixture', name: 'Fixture Provider',
    listModels: async () => [],
    complete: async ({ model }) => {
      attempts.push(model);
      if (model === 'fixture/primary') {
        throw new AIArchitectureError('Rate limited.', {
          code: 'PROVIDER_RATE_LIMITED', provider: 'fixture', status: 429, retryable: true,
        });
      }
      return { id: 'fallback-result', model, content: 'Fallback answer.', usage: null };
    },
    async *stream() { yield { type: 'done', model: 'fixture/primary', usage: null }; },
  });
  await architecture.models.setSelection({
    provider: 'fixture', modelId: 'fixture/primary', fallbackModelIds: ['fixture/backup'],
  });
  const result = await architecture.forge.request({
    provider: 'fixture', messages: [{ role: 'user', content: 'Try a fallback.' }],
  });
  assert.deepEqual(attempts, ['fixture/primary', 'fixture/backup']);
  assert.equal(result.model, 'fixture/backup');
  assert.equal(result.attempts, 2);
  architecture.destroy();
});

test('Forge blocks prompts over the token budget before contacting a provider', async () => {
  let calls = 0;
  const fetchRef = async () => { calls += 1; return openRouterSuccess(); };
  const { architecture } = createArchitecture({ fetchRef });
  await architecture.models.setSelection({ provider: 'openrouter', modelId: 'openai/test-model' });
  await assert.rejects(
    architecture.forge.request({
      messages: [{ role: 'user', content: 'x'.repeat(110000) }],
    }),
    error => error.code === 'INPUT_TOKEN_BUDGET_EXCEEDED',
  );
  assert.equal(calls, 0);
  architecture.destroy();
});

test('missing credentials fail safely without exposing or persisting a key', async () => {
  const { architecture } = createArchitecture({ key: null, fetchRef: async () => openRouterSuccess() });
  await architecture.models.setSelection({ provider: 'openrouter', modelId: 'openai/test-model' });
  await assert.rejects(
    architecture.forge.request({ messages: [{ role: 'user', content: 'Hello' }] }),
    error => error.code === 'MISSING_API_KEY',
  );
  architecture.destroy();
});

test('streaming never switches models after partial text has been delivered', async () => {
  const { architecture } = createArchitecture();
  const attempts = [];
  architecture.registerProvider({
    id: 'stream-fixture', name: 'Streaming fixture',
    listModels: async () => [],
    complete: async () => ({ content: 'unused' }),
    async *stream({ model }) {
      attempts.push(model);
      yield { type: 'delta', text: 'A partial answer.' };
      throw new AIArchitectureError('Stream interrupted.', {
        code: 'STREAM_INTERRUPTED', provider: 'stream-fixture', retryable: true,
      });
    },
  });
  await architecture.models.setSelection({
    provider: 'stream-fixture',
    modelId: 'stream-fixture/primary',
    fallbackModelIds: ['stream-fixture/backup'],
  });

  const received = [];
  await assert.rejects(async () => {
    for await (const event of architecture.forge.stream({
      provider: 'stream-fixture',
      messages: [{ role: 'user', content: 'Continue.' }],
    })) received.push(event);
  }, error => error.code === 'STREAM_INTERRUPTED');
  assert.deepEqual(attempts, ['stream-fixture/primary']);
  assert.deepEqual(received.map(event => event.text), ['A partial answer.']);
  architecture.destroy();
});

test('known model context length is enforced before provider traffic', async () => {
  let calls = 0;
  const { architecture } = createArchitecture({ fetchRef: async () => { calls += 1; return openRouterSuccess(); } });
  architecture.registerProvider({
    id: 'small-window', name: 'Small-window provider',
    listModels: async () => [{ id: 'small-window/model', contextLength: 64 }],
    complete: async () => { calls += 1; return { content: 'unexpected' }; },
    async *stream() {},
  });
  await architecture.models.listModels({ provider: 'small-window', refresh: true });
  await architecture.models.setSelection({ provider: 'small-window', modelId: 'small-window/model' });
  await assert.rejects(
    architecture.forge.request({
      provider: 'small-window',
      messages: [{ role: 'user', content: 'A'.repeat(500) }],
      maxTokens: 20,
    }),
    error => error.code === 'INPUT_TOKEN_BUDGET_EXCEEDED' || error.code === 'CONTEXT_WINDOW_EXCEEDED',
  );
  assert.equal(calls, 0);
  architecture.destroy();
});


test('token estimates handle non-Latin writing scripts without the ASCII-only undercount', () => {
  const english = estimateTokens('The cat');
  const telugu = estimateTokens('తెలుగు కథ');
  assert.equal(english, 2);
  assert.ok(telugu >= Array.from('తెలుగు కథ').filter(character => character !== ' ').length);
});

test('Forge enforces its configured concurrent-request limit and releases completed slots', async () => {
  const { architecture } = createArchitecture({ maxConcurrent: 1 });
  let releaseFirst;
  let markStarted;
  const gate = new Promise(resolve => { releaseFirst = resolve; });
  const started = new Promise(resolve => { markStarted = resolve; });
  architecture.registerProvider({
    id: 'queue-fixture', name: 'Queue fixture',
    listModels: async () => [],
    complete: async () => {
      markStarted();
      await gate;
      return { content: 'Completed.' };
    },
    async *stream() {},
  });
  await architecture.models.setSelection({ provider: 'queue-fixture', modelId: 'queue-fixture/model' });

  const first = architecture.forge.request({
    provider: 'queue-fixture', messages: [{ role: 'user', content: 'First request.' }],
  });
  await started;
  assert.equal(architecture.forge.activeRequestCount, 1);
  await assert.rejects(
    architecture.forge.request({
      provider: 'queue-fixture', messages: [{ role: 'user', content: 'Second request.' }],
    }),
    error => error.code === 'REQUEST_LIMIT_REACHED',
  );
  releaseFirst();
  await first;
  assert.equal(architecture.forge.activeRequestCount, 0);
  architecture.destroy();
});

test('Forge cancellation reaches the provider and releases the active request slot', async () => {
  let markStarted;
  const started = new Promise(resolve => { markStarted = resolve; });
  const fetchRef = async (_url, { signal }) => new Promise((_resolve, reject) => {
    const abort = () => {
      const error = new Error('Request aborted.');
      error.name = 'AbortError';
      reject(error);
    };
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    markStarted();
  });
  const { architecture } = createArchitecture({ fetchRef });
  await architecture.models.setSelection({ provider: 'openrouter', modelId: 'openai/test-model' });
  const controller = new AbortController();
  const pending = architecture.forge.request({
    messages: [{ role: 'user', content: 'Cancel this request.' }],
    signal: controller.signal,
  });
  await started;
  controller.abort();
  await assert.rejects(pending, error => error.code === 'REQUEST_CANCELLED');
  assert.equal(architecture.forge.activeRequestCount, 0);
  architecture.destroy();
});

test('OpenRouter classifies rate-limit responses as retryable provider errors', async () => {
  const fetchRef = async () => new Response(JSON.stringify({
    error: { message: 'Too many requests.' },
  }), { status: 429, headers: { 'content-type': 'application/json' } });
  const { architecture } = createArchitecture({ fetchRef });
  await architecture.models.setSelection({ provider: 'openrouter', modelId: 'openai/test-model' });
  await assert.rejects(
    architecture.forge.request({ messages: [{ role: 'user', content: 'Test rate limit.' }] }),
    error => error.code === 'PROVIDER_RATE_LIMITED' && error.status === 429 && error.retryable === true,
  );
  architecture.destroy();
});

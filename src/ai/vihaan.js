export function createVihaan({ sfie, promptManager, forge } = {}) {
  if (!sfie?.retrieve || !promptManager?.build || !forge?.request || !forge?.stream) {
    throw new TypeError('Vihaan requires SFIE, the prompt manager and Forge.');
  }

  async function prepare({
    message,
    template = 'author-assistant',
    bookId,
    editionId,
    chapterId,
    includeChapterContent = true,
    includeStoryBible = true,
    maxBibleEntries = 24,
    maxChapterCharacters = 10000,
    additionalInstructions = '',
  } = {}) {
    const result = await sfie.retrieve({
      message,
      bookId,
      editionId,
      chapterId,
      includeChapterContent,
      includeStoryBible,
      maxBibleEntries,
      maxChapterCharacters,
    });
    const messages = promptManager.build({
      template,
      message,
      context: result.context,
      additionalInstructions,
    });
    return { messages, context: result.context, retrieval: result.retrieval, template };
  }

  async function assist(input = {}) {
    const prepared = await prepare(input);
    const response = await forge.request({
      messages: prepared.messages,
      provider: input.provider ?? 'openrouter',
      model: input.model ?? null,
      maxTokens: input.maxTokens,
      temperature: input.temperature,
      topP: input.topP,
      signal: input.signal,
      onEvent: input.onEvent,
    });
    return Object.freeze({
      ...response,
      template: prepared.template,
      contextSelection: prepared.context.selection,
      retrieval: prepared.retrieval,
      contextWarnings: prepared.context.warnings,
    });
  }

  async function* stream(input = {}) {
    const prepared = await prepare(input);
    yield {
      type: 'context',
      template: prepared.template,
      contextSelection: prepared.context.selection,
      retrieval: prepared.retrieval,
      contextWarnings: prepared.context.warnings,
    };
    yield* forge.stream({
      messages: prepared.messages,
      provider: input.provider ?? 'openrouter',
      model: input.model ?? null,
      maxTokens: input.maxTokens,
      temperature: input.temperature,
      topP: input.topP,
      signal: input.signal,
      onEvent: input.onEvent,
    });
  }

  return Object.freeze({
    assist,
    stream,
    buildPrompt: prepare,
    getContext: options => sfie.retrieve(options),
  });
}

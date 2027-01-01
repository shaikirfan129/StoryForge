import { AIArchitectureError } from './errors.js?v=20270102-module08-vihaan-ai-4';

export const DEFAULT_MAX_OUTPUT_TOKENS = 1200;
export const MAX_OUTPUT_TOKENS = 8192;
export const DEFAULT_CONTEXT_LIMIT = 32768;

function flattenText(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(flattenText).join(' ');
  if (typeof value === 'object') {
    return Object.entries(value).map(([key, child]) => key + ': ' + flattenText(child)).join('\n');
  }
  return '';
}

export function estimateTokens(value) {
  const text = flattenText(value);
  if (!text) return 0;

  // ASCII prose averages several characters per token. Non-ASCII scripts,
  // including Telugu and other Indic scripts, can tokenise more densely, so
  // count each Unicode code point separately instead of using an ASCII-only
  // characters-per-token heuristic.
  let asciiCharacters = 0;
  let nonAsciiCodePoints = 0;
  for (const character of text) {
    if (character.codePointAt(0) <= 0x7F) asciiCharacters += 1;
    else nonAsciiCodePoints += 1;
  }
  return Math.ceil(asciiCharacters / 4) + nonAsciiCodePoints;
}

export function createTokenBudget(messages, {
  maxOutputTokens = DEFAULT_MAX_OUTPUT_TOKENS,
  contextLimit = DEFAULT_CONTEXT_LIMIT,
  maxInputTokens = 24000,
} = {}) {
  const output = Number(maxOutputTokens);
  if (!Number.isFinite(output) || output < 1) {
    throw new AIArchitectureError('Output token limit must be a positive number.', { code: 'INVALID_TOKEN_LIMIT' });
  }
  const requestedOutput = Math.min(MAX_OUTPUT_TOKENS, Math.floor(output));
  const inputTokens = estimateTokens(messages);
  const limit = Math.max(1, Number(contextLimit) || DEFAULT_CONTEXT_LIMIT);
  const inputLimit = Math.min(limit, Math.max(1, Number(maxInputTokens) || 24000));
  if (inputTokens > inputLimit) {
    throw new AIArchitectureError(
      'This request contains about ' + inputTokens + ' input tokens. The current input budget is ' + inputLimit + '. Shorten the manuscript context or reduce the selected material.',
      { code: 'INPUT_TOKEN_BUDGET_EXCEEDED' },
    );
  }
  if (inputTokens + requestedOutput > limit) {
    throw new AIArchitectureError(
      'The estimated prompt and response exceed this model’s ' + limit + '-token context window. Reduce context or the response limit.',
      { code: 'CONTEXT_WINDOW_EXCEEDED' },
    );
  }
  return Object.freeze({
    estimatedInputTokens: inputTokens,
    maxOutputTokens: Math.min(requestedOutput, Math.max(1, limit - inputTokens)),
    contextLimit: limit,
    remainingTokens: Math.max(0, limit - inputTokens),
  });
}

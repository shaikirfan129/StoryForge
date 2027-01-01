export class AIArchitectureError extends Error {
  constructor(message, { code = 'AI_ERROR', provider = null, status = null, retryable = false, cause = null } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'AIArchitectureError';
    this.code = code;
    this.provider = provider;
    this.status = status;
    this.retryable = retryable;
  }
}

export function normaliseAIError(error, provider = null) {
  if (error instanceof AIArchitectureError) return error;
  if (error?.name === 'AbortError') {
    return new AIArchitectureError('The AI request was cancelled.', {
      code: 'REQUEST_CANCELLED', provider, cause: error,
    });
  }
  return new AIArchitectureError(error?.message || 'The AI request failed.', {
    code: 'PROVIDER_ERROR', provider, retryable: false, cause: error,
  });
}

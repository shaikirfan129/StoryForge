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
  // Keep typed provider errors intact even if an adapter was imported through
  // a different cache-busting module URL and therefore has another class identity.
  if (error?.name === 'AIArchitectureError' && typeof error.code === 'string') {
    return new AIArchitectureError(error.message || 'The AI request failed.', {
      code: error.code,
      provider: error.provider ?? provider,
      status: error.status ?? null,
      retryable: Boolean(error.retryable),
      cause: error.cause ?? error,
    });
  }
  if (error?.name === 'AbortError') {
    return new AIArchitectureError('The AI request was cancelled.', {
      code: 'REQUEST_CANCELLED', provider, cause: error,
    });
  }
  return new AIArchitectureError(error?.message || 'The AI request failed.', {
    code: 'PROVIDER_ERROR', provider, retryable: false, cause: error,
  });
}

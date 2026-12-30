const VALID_STATUSES = new Set(['loading', 'ready', 'error']);

function freezeSnapshot(value) {
  return Object.freeze({
    ...value,
    history: Object.freeze([...(value.history ?? [])]),
    lifecycle: Object.freeze({ ...(value.lifecycle ?? {}) }),
    error: value.error && typeof value.error === 'object' ? Object.freeze({ ...value.error }) : value.error,
  });
}

function normaliseError(error) {
  if (error && typeof error === 'object') {
    return {
      name: typeof error.name === 'string' ? error.name : 'Error',
      message: typeof error.message === 'string' ? error.message : 'Something went wrong.',
    };
  }
  return { name: 'Error', message: String(error || 'Something went wrong.') };
}

export function createAppState(initial = {}) {
  let snapshot = freezeSnapshot({
    status: 'loading',
    route: 'home',
    history: ['home'],
    error: null,
    lifecycle: { visibility: 'visible', connection: 'online' },
    recoveryCount: 0,
    ...initial,
  });
  const listeners = new Set();

  function publish(next) {
    snapshot = freezeSnapshot({
      ...snapshot,
      ...next,
      history: [...(next.history ?? snapshot.history)],
      lifecycle: { ...snapshot.lifecycle, ...(next.lifecycle ?? {}) },
    });
    for (const listener of [...listeners]) listener(snapshot);
    return snapshot;
  }

  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('State listener must be a function.');
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setStatus(status) {
      if (!VALID_STATUSES.has(status)) throw new TypeError(`Invalid application status: ${status}`);
      if (snapshot.status === status && (status !== 'ready' || snapshot.error === null)) return snapshot;
      return publish({ status, error: status === 'ready' ? null : snapshot.error });
    },
    setNavigation(route, history, { status = 'ready' } = {}) {
      if (typeof route !== 'string' || route.trim() === '') throw new TypeError('Route must be a non-empty string.');
      if (!Array.isArray(history) || history.length === 0) throw new TypeError('Navigation history must contain a route.');
      if (!VALID_STATUSES.has(status)) throw new TypeError(`Invalid application status: ${status}`);
      return publish({ route, history: [...history], status, error: status === 'ready' ? null : snapshot.error });
    },
    setError(error) {
      const nextError = normaliseError(error);
      if (snapshot.status === 'error' && snapshot.error?.message === nextError.message) return snapshot;
      return publish({ status: 'error', error: nextError });
    },
    setLifecycle(lifecycle) {
      return publish({ lifecycle });
    },
    recover(route = 'home') {
      return publish({
        status: 'ready',
        route,
        history: [route],
        error: null,
        recoveryCount: snapshot.recoveryCount + 1,
      });
    },
  });
}

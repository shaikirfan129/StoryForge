export function attachAppLifecycle({
  state,
  windowRef = globalThis.window ?? null,
  documentRef = globalThis.document ?? null,
} = {}) {
  if (!state) throw new TypeError('App lifecycle requires shared application state.');

  const syncConnection = () => {
    state.setLifecycle({ connection: windowRef?.navigator?.onLine === false ? 'offline' : 'online' });
  };
  const syncVisibility = () => {
    state.setLifecycle({ visibility: documentRef?.visibilityState === 'hidden' ? 'hidden' : 'visible' });
  };

  windowRef?.addEventListener?.('online', syncConnection);
  windowRef?.addEventListener?.('offline', syncConnection);
  documentRef?.addEventListener?.('visibilitychange', syncVisibility);
  syncConnection();
  syncVisibility();

  return () => {
    windowRef?.removeEventListener?.('online', syncConnection);
    windowRef?.removeEventListener?.('offline', syncConnection);
    documentRef?.removeEventListener?.('visibilitychange', syncVisibility);
  };
}

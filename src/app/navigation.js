function decodeHash(hash) {
  try { return decodeURIComponent(hash); } catch { return ''; }
}

function routeFromLocation(windowRef, registry) {
  const hash = windowRef?.location?.hash?.replace(/^#/, '') ?? '';
  const routeId = decodeHash(hash);
  return registry.hasRoute(routeId) ? routeId : 'home';
}

export function createNavigationController({ registry, state, windowRef = globalThis.window ?? null }) {
  if (!registry || !state) throw new TypeError('Navigation requires a route registry and app state.');

  let started = false;

  function writeLocation(routeId, replace = false) {
    if (!windowRef?.history || !windowRef?.location) return;
    const url = `#${encodeURIComponent(routeId)}`;
    const method = replace ? 'replaceState' : 'pushState';
    windowRef.history[method]({ storyForgeRoute: routeId }, '', url);
  }

  function navigate(routeId, { replace = false } = {}) {
    const route = registry.getRoute(routeId);
    if (!route) return false;

    const current = state.getSnapshot();
    let history = [...current.history];
    if (route.tab) {
      history = [routeId];
    } else if (replace) {
      history = [...history.slice(0, -1), routeId];
      if (history.length === 0) history = [routeId];
    } else if (history.at(-1) !== routeId) {
      history.push(routeId);
    }

    state.setNavigation(routeId, history);
    writeLocation(routeId, replace);
    return true;
  }

  function handlePopState() {
    const routeId = routeFromLocation(windowRef, registry);
    const current = state.getSnapshot();
    const priorIndex = current.history.lastIndexOf(routeId);
    const history = priorIndex >= 0
      ? current.history.slice(0, priorIndex + 1)
      : [...current.history, routeId];
    state.setNavigation(routeId, history);
  }

  function start() {
    if (started) return;
    started = true;
    const routeId = routeFromLocation(windowRef, registry);
    state.setNavigation(routeId, [routeId], { status: state.getSnapshot().status });
    const hashRoute = windowRef?.location?.hash?.replace(/^#/, '') ?? '';
    if (!hashRoute || !registry.hasRoute(decodeHash(hashRoute))) writeLocation(routeId, true);
    windowRef?.addEventListener?.('popstate', handlePopState);
  }

  function canBack() {
    const current = state.getSnapshot();
    if (current.history.length > 1) return true;

    const route = registry.getRoute(current.route);
    if (!route || route.tab || route.id === 'home') return false;
    if (route.backTo && registry.hasRoute(route.backTo)) return true;
    return registry.hasRoute('home');
  }

  function back() {
    const current = state.getSnapshot();
    if (current.history.length <= 1) {
      const route = registry.getRoute(current.route);
      const fallback = route?.backTo && registry.hasRoute(route.backTo)
        ? route.backTo
        : (!route?.tab && current.route !== 'home' && registry.hasRoute('home') ? 'home' : null);
      if (!fallback || fallback === current.route) return false;
      return navigate(fallback, { replace: true });
    }

    if (windowRef?.history?.back) {
      windowRef.history.back();
      return true;
    }

    const history = current.history.slice(0, -1);
    state.setNavigation(history.at(-1), history);
    return true;
  }

  function recover(routeId = 'home') {
    if (!registry.hasRoute(routeId)) routeId = 'home';
    state.recover(routeId);
    writeLocation(routeId, true);
    return routeId;
  }

  function stop() {
    if (!started) return;
    windowRef?.removeEventListener?.('popstate', handlePopState);
    started = false;
  }

  return Object.freeze({ start, stop, navigate, back, canBack, recover });
}

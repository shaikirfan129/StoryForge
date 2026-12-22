const DEFAULT_ROUTES = Object.freeze(['home', 'library', 'ai', 'account']);

/**
 * Owns the four primary application destinations.
 * Screen-specific cleanup and rendering remain injected by the application shell.
 */
export function createNavigationController({
  documentRef,
  routes = DEFAULT_ROUTES,
  onBeforeNavigate = () => {},
  onAfterNavigate = () => {}
} = {}) {
  if (!documentRef) throw new TypeError('A document reference is required.');

  const allowedRoutes = new Set(routes);
  let currentRoute = null;

  function navigate(nextRoute) {
    if (!allowedRoutes.has(nextRoute)) return false;
    if (nextRoute === currentRoute) return true;

    const previousRoute = currentRoute;
    if (onBeforeNavigate({ from: previousRoute, to: nextRoute }) === false) {
      return false;
    }

    for (const route of routes) {
      const view = documentRef.getElementById(route + 'View');
      if (view) view.classList.toggle('hidden', route !== nextRoute);
    }

    documentRef.querySelectorAll('[data-nav]').forEach(button => {
      const active = button.dataset.nav === nextRoute;
      button.classList.toggle('active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
    });

    currentRoute = nextRoute;
    onAfterNavigate({ from: previousRoute, to: nextRoute });
    return true;
  }

  function handleDocumentClick(event) {
    const button = event.target?.closest?.('[data-nav]');
    if (!button) return;
    if (!allowedRoutes.has(button.dataset.nav)) return;
    event.preventDefault();
    navigate(button.dataset.nav);
  }

  documentRef.addEventListener('click', handleDocumentClick);

  return Object.freeze({
    navigate,
    getCurrentRoute: () => currentRoute,
    destroy() {
      documentRef.removeEventListener('click', handleDocumentClick);
    }
  });
}

export { DEFAULT_ROUTES };

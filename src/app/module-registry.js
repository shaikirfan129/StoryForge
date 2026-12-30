import { validateModuleDescriptor } from '../core/module-contract.js';

const ROUTE_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

function validateRoute(route, moduleId) {
  if (!route || typeof route !== 'object' || Array.isArray(route)) {
    throw new TypeError(`Module "${moduleId}" contains an invalid route descriptor.`);
  }
  if (typeof route.id !== 'string' || !ROUTE_ID_PATTERN.test(route.id)) {
    throw new TypeError(`Route ids must be lowercase slugs. Invalid route in module "${moduleId}".`);
  }
  if (typeof route.title !== 'string' || route.title.trim() === '') {
    throw new TypeError(`Route "${route.id}" requires a title.`);
  }
}

export function createModuleRegistry() {
  const modules = new Map();
  const routes = new Map();
  const screens = new Map();

  function registerModule(descriptor) {
    const result = validateModuleDescriptor(descriptor);
    if (!result.valid) throw new TypeError(result.errors.join(' '));
    if (modules.has(descriptor.id)) {
      throw new Error(`Module already registered: ${descriptor.id}`);
    }

    const declaredRoutes = descriptor.routes ?? [];
    const declaredScreens = descriptor.screens ?? {};
    if (!Array.isArray(declaredRoutes)) {
      throw new TypeError(`Module "${descriptor.id}" routes must be an array.`);
    }
    if (!declaredScreens || typeof declaredScreens !== 'object' || Array.isArray(declaredScreens)) {
      throw new TypeError(`Module "${descriptor.id}" screens must be an object.`);
    }

    const seenRouteIds = new Set();
    const routePlans = declaredRoutes.map(route => {
      validateRoute(route, descriptor.id);
      if (routes.has(route.id) || seenRouteIds.has(route.id)) {
        throw new Error(`Route already registered: ${route.id}`);
      }
      seenRouteIds.add(route.id);
      const screenOwner = route.screenOwner ?? descriptor.id;
      if (screenOwner !== descriptor.id && descriptor.id !== 'core-shell') {
        throw new Error(`Module "${descriptor.id}" cannot assign screen ownership to "${screenOwner}".`);
      }
      return { ...route, ownerModuleId: descriptor.id, screenOwner };
    });
    const routePlanById = new Map(routePlans.map(route => [route.id, route]));
    const screenPlans = Object.entries(declaredScreens);

    for (const [routeId, renderer] of screenPlans) {
      if (typeof renderer !== 'function') {
        throw new TypeError(`Screen renderer for "${routeId}" must be a function.`);
      }
      const targetRoute = routePlanById.get(routeId) ?? routes.get(routeId);
      if (!targetRoute) {
        throw new Error(`Module "${descriptor.id}" cannot register a screen for unknown route "${routeId}".`);
      }
      if (targetRoute.screenOwner !== descriptor.id) {
        throw new Error(`Module "${descriptor.id}" does not own the screen for route "${routeId}".`);
      }
      if (screens.has(routeId)) throw new Error(`A screen is already registered for route "${routeId}".`);
    }

    modules.set(descriptor.id, Object.freeze({
      id: descriptor.id,
      name: descriptor.name,
      version: descriptor.version,
    }));
    for (const route of routePlans) routes.set(route.id, Object.freeze(route));
    for (const [routeId, renderer] of screenPlans) {
      screens.set(routeId, { moduleId: descriptor.id, renderer });
    }

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      for (const [routeId, screen] of screens) {
        if (screen.moduleId === descriptor.id) screens.delete(routeId);
      }
      for (const [routeId, route] of routes) {
        if (route.ownerModuleId === descriptor.id) routes.delete(routeId);
      }
      modules.delete(descriptor.id);
    };
  }

  function registerScreen(moduleId, routeId, renderer) {
    if (!modules.has(moduleId)) throw new Error(`Module is not registered: ${moduleId}`);
    const route = routes.get(routeId);
    if (!route) throw new Error(`Cannot register a screen for unknown route "${routeId}".`);
    if (route.screenOwner !== moduleId) {
      throw new Error(`Module "${moduleId}" does not own the screen for route "${routeId}".`);
    }
    if (typeof renderer !== 'function') throw new TypeError('Screen renderer must be a function.');
    if (screens.has(routeId)) throw new Error(`A screen is already registered for route "${routeId}".`);
    screens.set(routeId, { moduleId, renderer });
    return () => {
      if (screens.get(routeId)?.renderer === renderer) screens.delete(routeId);
    };
  }

  return Object.freeze({
    registerModule,
    registerScreen,
    hasRoute: routeId => routes.has(routeId),
    getRoute: routeId => routes.get(routeId) ?? null,
    resolveRoute: routeId => routes.get(routeId) ?? routes.get('home') ?? null,
    getScreen: routeId => screens.get(routeId)?.renderer ?? null,
    getScreenOwner: routeId => routes.get(routeId)?.screenOwner ?? null,
    getModule: moduleId => modules.get(moduleId) ?? null,
    listModules: () => [...modules.values()],
    listRoutes: () => [...routes.values()],
  });
}

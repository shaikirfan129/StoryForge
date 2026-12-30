# Module 01 — Core App and Navigation

**Status:** Merged and accepted — PRs #30 and #31  
**Owner:** Core application runtime  
**Depends on:** Module 00 — Foundation and mobile UI shell

## Purpose

Module 01 owns the single application runtime: module registration, route resolution, navigation history, shared application state, app lifecycle and shell-level recovery. Feature modules provide screens through the registration contract; they do not create their own router, bottom navigation or global state store.

## Responsibilities

- Compose the app runtime from one module registry, one observable state store and one navigation controller.
- Keep the Home, Library, AI and Account destinations in the established bottom navigation.
- Resolve detail routes for books, chapters, editions and supporting tools.
- Allow feature modules to register new routes and renderers, or provide the renderer for a route reserved for that module.
- Keep browser URL fragments and browser back/forward navigation in sync with in-app navigation.
- Track loading, ready and error states, online/offline connectivity and document visibility.
- Provide an accessible error/recovery screen and an offline notice without replacing the active screen.
- Clean up listeners and subscriptions when the runtime is destroyed.

## Runtime architecture

### Bootstrap

`src/app/bootstrap.js` composes the runtime. It creates the registry and state store, registers the core routes, registers any supplied feature-module descriptors, attaches the lifecycle listeners, starts navigation and mounts the existing shell.

`bootstrap(root, { modules })` accepts optional module descriptors. Calling it again for the same root returns the existing runtime instead of mounting a second shell. The returned runtime exposes `registry`, `state`, `navigation`, a live `status` getter and `destroy()`.

### Module and screen registration

`src/app/module-registry.js` owns module metadata, route metadata and screen renderers. Module ids and route ids must be unique. A route has one owning module and one designated screen owner. A feature module may provide a screen for a reserved route only when its id matches that route's `screenOwner`.

A module descriptor uses this shape:

```js
{
  id: 'module-15-research',
  name: 'Research',
  version: '1.0.0',
  routes: [
    {
      id: 'research-workspace',
      title: 'Research workspace',
      module: '15',
      description: 'Sources and research notes.'
    }
  ],
  screens: {
    'research-workspace': ({ route, state, navigate, back }) => (
      '<section><h1>' + route.title + '</h1></section>'
    )
  }
}
```

A module that is implementing an existing reserved screen can register only its screen:

```js
{
  id: 'module-03-library',
  name: 'Library',
  version: '1.0.0',
  screens: {
    library: ({ route }) => '<section><h1>' + route.title + '</h1></section>'
  }
}
```

The screen renderer receives the route, an immutable state snapshot, the shared `navigate` and `back` functions, and the registry. It must return an HTML string. Modules must not create a competing router or a second global state store. Module-owned dynamic text must be escaped before being inserted into HTML.

### Shared application state

`src/app/app-state.js` provides one observable store per mounted app root. Its snapshot contains:

- `status`: `loading`, `ready` or `error`.
- `route` and the in-app `history` stack.
- A normalized `error` object when a screen fails.
- `lifecycle.visibility`: `visible` or `hidden`.
- `lifecycle.connection`: `online` or `offline`.
- `recoveryCount` for explicit recovery actions.

Consumers read snapshots and subscribe to changes. State transitions are performed by the runtime, not by feature-screen markup.

### Navigation and URLs

`src/app/navigation.js` is the only navigation controller. It validates destinations against the registry, manages in-app history and writes route ids to the URL fragment (for example, `#library`). A direct link to a registered route opens that screen. Browser back/forward events update the shared route state. The four established primary tabs reset the in-app detail stack; detail screens remain free of a duplicate bottom navigation bar.

### Lifecycle and recovery

`src/app/lifecycle.js` owns the online/offline and visibility event listeners and updates the shared state store. The shell displays an offline notice while retaining the current screen. Screen-rendering errors are normalized into shared error state and shown through a recovery screen with a Return to Home action. Runtime destruction removes event listeners and subscriptions.

## Files

- `src/app/bootstrap.js`
- `src/app/module-registry.js`
- `src/app/app-state.js`
- `src/app/navigation.js`
- `src/app/lifecycle.js`
- `src/app/routes.js`
- `src/app/shell.js`
- `src/styles/base.css`
- `tests/unit/module-registry.test.js`
- `tests/unit/app-state.test.js`
- `tests/unit/navigation.test.js`
- `tests/unit/lifecycle.test.js`
- `tests/browser/foundation.spec.js`

## Completion criteria

- [x] The shell receives one registry, one state store and one navigation controller.
- [x] Duplicate module ids and route ids are rejected.
- [x] Reserved screen ownership prevents one module from replacing another module's screen.
- [x] Modules can register unique routes and screens.
- [x] Primary tabs and detail routes use one navigation controller.
- [x] URL fragments support deep links and browser history.
- [x] Deep-linked detail screens navigate to their declared parent; routes without a parent fall back to Home.
- [x] Modules can register new screens after bootstrap through the same central registry and router.
- [x] Loading, empty, error/recovery and offline states are covered by the shell and acceptance tests.
- [x] Lifecycle and shell listeners have explicit cleanup.
- [x] Initial implementation PR #30 passed both automated CI jobs (run #17, ID `52848650936`).
- [x] Follow-up audit PR #31 passed the latest-head acceptance run #25 (ID `52851349331`): 25 unit tests passed, 0 failed; all 14 mobile Chromium browser tests passed; syntax checks and production build passed.
- [x] The final audited merge passed post-merge CI run #26 (ID `52851532541`) with both jobs successful.
- [x] GitHub Pages build and deployment succeeded for final audited merge commit `e64420147a3e76ac0ac262bb8f4c9397710afcf8` (Pages run #88, ID `52851529950`).

## Boundaries and deferrals

Module 01 does not implement IndexedDB or persistence (Module 02), book/series CRUD (Module 03), book metadata (Module 04), edition data (Module 05), rich writing (Module 06), story canon (Module 07), AI orchestration (Module 08), or audio playback (Module 18). It also does not add a service worker, offline data cache, install icons, Capacitor or Android native code.


**Verification note:** The Pages deployment workflow succeeded. A direct live-page fetch was not available in this session, so this document does not claim an independent manual browser smoke test against the published URL.

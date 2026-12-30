# Module 01 — Core App and Navigation Handoff

**Status:** Accepted and merged  
**Branch:** `module-01-core-app-navigation`  
**Base:** `main`  
**PR:** [#30](https://github.com/shaikirfan129/StoryForge/pull/30)  
**Merge commit:** `29962a21ed98552ab5419b33e8072cfe978f8622`

## Summary

Module 01 builds a single app runtime on top of the Module 00 mobile shell. The runtime centralises module/route ownership, screen registration, global state, browser navigation, lifecycle listeners and error recovery.

## Implemented in this branch

- Module registry with unique module/route validation, route ownership and screen-owner checks.
- A shared observable app-state store with loading, ready, error, navigation and lifecycle state.
- One navigation controller for primary tabs, detail routes, URL fragments, deep links and browser back/forward.
- Lifecycle listeners for connection and visibility state, including explicit teardown.
- Bootstrap composition with optional feature module descriptors and one mounted runtime per root element.
- Shell integration that preserves Module 00 screens while rendering registered module screens when supplied.
- Shell loading, error/recovery and offline states.
- Unit tests for registry, state, navigation and lifecycle.
- Browser tests for the existing mobile shell, deep links, detail back navigation and one primary navigation surface.
- Module 01 specification and architecture notes.

## Public module contract

Provide a descriptor to `bootstrap(root, { modules: [descriptor] })`. A descriptor includes `id`, `name`, and `version`; optional `routes` declare new destinations; optional `screens` map route ids to HTML-string render functions.

To replace a reserved placeholder, the descriptor id must match the route's configured `screenOwner`. Current reserved owners are documented in `src/app/routes.js`. Duplicate module ids, route ids and screen registrations are rejected.

A screen receives `{ route, state, navigate, back, registry }`. The state is a read-only snapshot; the runtime remains the single owner of state and navigation.

## Verified acceptance

PR #30 automated run #17 (`52848650936`) completed successfully. Both `unit-and-build` and `browser` passed, including syntax checks, unit tests, production build and the Playwright mobile Chromium suite. GitHub Pages run #82 (`52848830482`) also completed its build and deployment jobs successfully for merge commit `29962a21ed98552ab5419b33e8072cfe978f8622`.

Run locally for repeat verification:

```bash
npm install
npm run check
npm test
npm run test:browser
npm run build
```

Verify on the deployed Pages URL:
1. Home, Library, AI and Account switch correctly.
2. A detail route opens with no duplicate bottom navigation and the back control returns to its parent.
3. A valid route fragment opens directly.
4. Browser back and forward keep the visible screen in sync.
5. An offline transition displays a notice without losing the current screen.
6. A screen-rendering failure displays the recovery UI and Return to Home works.
7. Repeated bootstrap calls do not create multiple shells; destroying the runtime cleans up listeners.

## Known boundaries

The existing screen bodies remain previews and placeholders where feature modules are not implemented. Offline notice does not imply offline data support. No storage, AI request engine, manuscript editing, service worker, install assets or Android packaging is included.

## Next module

Module 02 owns IndexedDB storage, repositories and persistence services. Later feature modules should use those services and register screens through this Module 01 contract rather than installing new routers or app-wide state.

**Deployment note:** GitHub Pages reported a successful build and deployment. A direct live-page fetch was not available in this session, so a human browser smoke check of the published URL remains a useful final confirmation.

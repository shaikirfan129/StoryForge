# Module 01 — Core App and Navigation Handoff

**Status:** Accepted and merged  
**Branch:** `module-01-core-app-navigation`  
**Base:** `main`  
**Initial implementation PR:** [#30](https://github.com/shaikirfan129/StoryForge/pull/30)  
**Follow-up audit PR:** [#31](https://github.com/shaikirfan129/StoryForge/pull/31)  
**Initial implementation merge:** `29962a21ed98552ab5419b33e8072cfe978f8622`  
**Final audited merge:** `e64420147a3e76ac0ac262bb8f4c9397710afcf8`

## Summary

Module 01 builds a single app runtime on top of the Module 00 mobile shell. The runtime centralises module/route ownership, screen registration, global state, browser navigation, lifecycle listeners and error recovery.

## Implemented in this branch

- Module registry with unique module/route validation, route ownership and screen-owner checks.
- A shared observable app-state store with loading, ready, error, navigation and lifecycle state.
- One navigation controller for primary tabs, detail routes, URL fragments, deep links and browser back/forward.
- Lifecycle listeners for connection and visibility state, including explicit teardown.
- Deep-linked detail routes use their declared `backTo` parent; detail routes without a parent fall back to Home. The Back control is shown only when the central router can resolve a destination.
- Bootstrap composition with optional feature module descriptors and one mounted runtime per root element. Runtime teardown allows a clean remount.
- Shell integration that preserves Module 00 screens while rendering registered module screens when supplied.
- Shell loading, error/recovery and offline states.
- Unit tests for registry, state, navigation and lifecycle.
- Browser tests for the existing mobile shell, deep-link parent traversal, book/chapter/supporting-tool navigation, module registration both at bootstrap and after startup, loading/empty/error/recovery/offline states, single navigation ownership and bootstrap idempotency/teardown.
- Module 01 specification and architecture notes.

## Public module contract

Provide a descriptor to `bootstrap(root, { modules: [descriptor] })`. A descriptor includes `id`, `name`, and `version`; optional `routes` declare new destinations; optional `screens` map route ids to HTML-string render functions.

To replace a reserved placeholder, the descriptor id must match the route's configured `screenOwner`. Current reserved owners are documented in `src/app/routes.js`. Duplicate module ids, route ids and screen registrations are rejected.

A screen receives `{ route, state, navigate, back, registry }`. The state is a read-only snapshot; the runtime remains the single owner of state and navigation.

## Verified acceptance

PR #30 automated run #17 (`52848650936`) completed successfully for the initial runtime. The deeper follow-up audit was merged in PR #31 only after its latest-head run #25 (`52851349331`) passed: **25 unit tests passed, 0 failed; all 14 Playwright mobile browser tests passed**, alongside syntax checks and the production build.

The final audited merge commit `e64420147a3e76ac0ac262bb8f4c9397710afcf8` also passed post-merge CI run #26 (`52851532541`) with both `unit-and-build` and `browser` successful. GitHub Pages run #88 (`52851529950`) completed its build, deploy and report jobs successfully for that merge commit.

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
3. A deep-linked chapter opens directly and Back walks through Book workspace to Library; a detail route without a parent falls back to Home.
4. A valid route fragment opens directly.
5. Browser back and forward keep the visible screen in sync.
6. An offline transition displays a notice without losing the current screen.
7. A screen-rendering failure displays the recovery UI and Return to Home works.
8. Feature modules can register after bootstrap and open their screens through the same router.
9. Repeated bootstrap calls do not create multiple shells; destroying the runtime cleans up listeners.

## Post-merge GitHub Pages startup hardening

The original static startup placeholder could remain visible indefinitely when the browser failed to load or execute `src/main.js`. The existing `main.js` catch handler cannot run when the entry module itself never starts.

Follow-up PR [#35 — Fix StoryForge startup stall on GitHub Pages](https://github.com/shaikirfan129/StoryForge/pull/35) adds:
- Cache-busting query versions to the HTML entry script, stylesheet, manifest, bootstrap import and storage bootstrap dependency.
- An HTML-level 12-second startup watchdog that replaces the original placeholder with an explicit recovery message, the startup script URL and a reload button.
- An entry-script error listener for download/parse failures that happen before `main.js` can execute.
- Static-host browser tests for failed entry-script downloads and a module that downloads but never starts.

PR #35 was merged as `0ea686fba106ca89b1f67ee0631c3e8c8104ebd6`. Latest-head CI run #58 (`52901032545`) passed: 28 unit tests, 28 mobile Chromium tests and 5 static-host tests, plus syntax checks and production build. This verifies the source and raw static-host behavior; live propagation to an end-user browser still needs confirmation.

## Known boundaries

The existing screen bodies remain previews and placeholders where feature modules are not implemented. Offline notice does not imply offline data support. No storage, AI request engine, manuscript editing, service worker, install assets or Android packaging is included.

## Next module

Module 02 owns IndexedDB storage, repositories and persistence services. Later feature modules should use those services and register screens through this Module 01 contract rather than installing new routers or app-wide state.

**Deployment note:** GitHub Pages run #88 (`52851529950`) completed successfully for the final audited merge. The deploy workflow is confirmed; a separate manual inspection in a real end-user browser was not performed in this audit.

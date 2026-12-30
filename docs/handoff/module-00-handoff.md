# StoryForge — Module 00 Handoff

## Handoff status

Module 00 now includes the foundation and a static, mobile-first application shell. The current implementation is awaiting final CI acceptance. This handoff must be updated with the latest commit SHA and successful workflow run IDs before the PR is considered merge-ready.

- Repository: https://github.com/shaikirfan129/StoryForge
- Pull request: https://github.com/shaikirfan129/StoryForge/pull/28
- Working branch: `module-00-foundation`
- Baseline branch: `main`
- Foundation baseline before the shell extension: `b3ff802303fdd05b0530d852ace3554f623574e6`

## Delivered foundation and shell

- Vite + native JavaScript ES-module application.
- Explicit bootstrap entry point.
- Shared module descriptor validation and duplicate-ID guard.
- Mobile-first shell with four primary destinations: Home, Library, AI and Account.
- Black and electric-blue visual system.
- Static preview destinations for Book workspace, Chapters, Writing Editor and Editions.
- Coming Soon placeholders for the remaining planned tools.
- Back navigation for detail screens; primary bottom navigation is hidden on detail screens.
- Route definitions separated into `src/app/routes.js`.
- Shell rendering and delegated navigation separated into `src/app/shell.js`.
- Node unit tests for route definitions and active-tab behaviour.
- Playwright mobile Chromium acceptance tests for startup, tab navigation, detail back navigation and horizontal overflow.
- GitHub Actions workflow for syntax, unit, production build and mobile browser checks.

## Module boundary decisions

Module 00 now owns the visual shell baseline and the static screen/navigation proof.

Module 01 must extend this work, not replace it with a competing application shell. Module 01 owns the production navigation and routing contract, module screen registration, global state, application lifecycle and navigation recovery.

Module 02 owns persistence. No Module 00 shell component writes books, chapters, notes, settings or API keys.

Modules 03–18 own the feature logic for their respective destinations. A visible page or preview does not mean that its feature is implemented.

## PWA and platform direction

- Development and feature completion remain browser-first and mobile-first.
- The manifest is a basic shell descriptor only. Icons, service worker, offline caching and full installability are deferred until their requirements are ready.
- Capacitor, Android project files, native plugins, Android Keystore integration and APK packaging are deferred until web feature development is complete and the app is stable.
- Layouts must remain touch-friendly and responsive during browser development.

## Known limitations

- No persistent book, chapter, edition or Story Bible data.
- No actual editor, AI requests, model manager, research storage or text-to-speech.
- No installability/offline guarantee yet: service worker and icon assets are not included.
- API-key storage is not implemented; do not add keys to the repository.
- CI installs dependencies with `npm install`; no package lockfile is committed yet.
- Mobile browser acceptance currently uses Playwright Chromium. Broader device/browser and accessibility coverage remains for later QA.

## Acceptance checklist

- [ ] Syntax checks pass.
- [ ] Node unit tests pass.
- [ ] Production build passes.
- [ ] Mobile Chromium shell tests pass.
- [ ] Latest GitHub Actions run has all jobs successful.
- [ ] PR scope and handoff match the accepted implementation.

## Final completion evidence

Pending the CI run for the latest shell commit. Record the commit SHA, workflow run IDs and job conclusions here before merging.

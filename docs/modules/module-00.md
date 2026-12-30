# Module 00 — Stabilization, Foundation and Mobile UI Shell

## Status

**Complete and merged.** PR #28 was merged into `main` as commit `8ab300563f8a0df7c39e78fb3c458bb9a47ab4a9`.

The shell implementation commit `49d4b9a8878a29af09a9e72b528d99fae5cb214e` passed both the push workflow run #11 (`52843713953`) and pull-request workflow run #12 (`52843722498`). Each run passed the unit/build and mobile browser jobs.

## Purpose

Create a reliable, testable application foundation and give the project its actual mobile-first visual and navigation shell. The shell establishes the destinations, screen hierarchy and visual language that later modules will progressively activate.

## Responsibilities

- Establish the JavaScript ES module and Vite build foundation.
- Establish a predictable application entry point and startup failure surface.
- Define module descriptor validation and duplicate-ID prevention.
- Provide the responsive mobile application frame.
- Establish the four primary bottom tabs: Home, Library, AI and Account.
- Provide initial page layouts for the primary tabs and preview screens for book overview, chapters, editor and editions.
- Reserve planned destinations with clear Coming Soon states.
- Apply the black and electric-blue visual direction consistently.
- Establish Node unit tests and mobile Playwright browser acceptance tests.
- Establish CI for syntax, unit, production build and browser checks.
- Document architecture decisions, module boundaries and acceptance requirements.

## Shell behaviour in Module 00

The shell provides only the navigation and presentation needed to prove the app structure:

- Primary tabs navigate between Home, Library, AI and Account.
- Detail-screen previews use a back action and do not show a duplicate bottom tab bar.
- The roadmap lists the planned destinations and their module ownership.
- Unimplemented controls are visibly disabled or labelled Coming Soon.
- No fake books, chapters, writing progress, AI responses or saved settings are presented as real user data.
- Navigation state is temporary and is not persisted.

## Module boundaries

Module 00 owns the stable visual shell baseline and its acceptance coverage.

**Module 01 — Core App and Navigation** is complete and merged in PR #30. It adds the production module/route registry, screen registration, shared application state, browser navigation, app lifecycle and shell-level recovery on top of this shell. It extends the existing shell rather than creating a competing second shell.

**Module 02 — Storage and Data Management** owns IndexedDB, repositories, schema versioning, migration and backup/restore. The Module 00 shell must not write application data directly.

Modules 03–18 own their respective book, writing, story management, AI, productivity, research, settings and audio functionality. Their screens may be represented as placeholders, but no underlying feature logic is claimed by Module 00.

## Explicitly out of scope

- Persistent books, chapters, editions, notes, goals or user settings.
- IndexedDB, localStorage migration, backup and restore.
- Real editing, rich-text formatting, word counts or manuscript persistence.
- AI requests, OpenRouter model selection, conversations or Story Bible analysis.
- Fully installable/offline PWA support, service worker and production icon assets.
- Capacitor, Android project, native plugins, Keystore and APK packaging.
- Production integration and full product QA (Module 19).

## Module contract

Every future module must declare:
- `id`: stable lowercase kebab-case identifier.
- `name`: human-readable module name.
- `version`: module contract version.
- Owned responsibilities and data.
- Public entry points and dependencies.
- Unit, integration and browser acceptance tests.

Module IDs must be unique. Modules must not directly mutate another module's owned data or DOM.

## Verification and acceptance

- `npm run check`: passed.
- `npm test`: passed, including route registry tests.
- `npm run build`: passed.
- `npm run test:browser`: passed in mobile Chromium.
- Primary tab navigation and detail back navigation: passed.
- 390 px mobile viewport horizontal overflow check: passed.
- GitHub Actions push run #11 and pull-request run #12: both successful.

## Completion rule

**Satisfied.** Module 00 acceptance passed on the implementation commit and the PR was merged into `main`. The final product features remain assigned to their later modules.

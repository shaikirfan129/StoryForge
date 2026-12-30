# Module 00 — Stabilization, Foundation and Mobile UI Shell

## Status

The foundation and initial mobile shell are implemented on the Module 00 branch. Final acceptance is pending the CI run for the latest commit. Do not merge this module until syntax, unit, build and mobile browser acceptance checks pass.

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

**Module 01 — Core App and Navigation** will build on this shell. It owns the production navigation and routing contract, module screen registration, global application state, lifecycle and navigation recovery. It must extend the existing shell rather than create a competing second shell.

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

## Verification

- `npm run check`: syntax checks for foundation, shell and route entry points.
- `npm test`: Node built-in unit tests, including route registry tests.
- `npm run build`: production bundle.
- `npm run test:browser`: mobile Chromium shell acceptance tests.
- GitHub Actions must pass all jobs before this module is accepted.

## Acceptance criteria

1. A clean checkout can install dependencies with `npm install`.
2. Syntax, unit tests and production build pass.
3. Browser acceptance confirms the app starts without page errors.
4. The four primary tabs are present, accessible and navigate to the correct screens.
5. Detail screens provide working back navigation without a duplicate bottom navigation bar.
6. The shell fits a 390 px mobile viewport without horizontal overflow.
7. Unimplemented features are clearly marked Coming Soon or disabled.
8. No fake user data, API key, private credential or manuscript is committed.
9. GitHub Actions runs syntax, unit, build and mobile browser checks on pushes and pull requests.
10. The Module 01 and Module 02 ownership boundaries remain explicit.

## Completion rule

Module 00 is not complete until the CI run for its final commit passes all jobs. A green local run alone is insufficient.

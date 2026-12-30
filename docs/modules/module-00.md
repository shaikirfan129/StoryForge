# Module 00 — Stabilization and Foundation

## Status
Acceptance criteria have passed on the current implementation. Merge is gated on the final CI run for the handoff update commit. This module establishes the clean-rebuild baseline; it does not implement the product features assigned to Modules 01–19.

## Purpose
Create a small, testable, documented application foundation and define the rules that every later module must follow.

## Repository baseline
The repository was reset on the current `main` branch to a single README file before this module began. There is no legacy application code in the current main tree to audit or migrate. Previous Git history remains available, but it is not part of the active application.

## Responsibilities
- Establish the JavaScript ES module and Vite build foundation.
- Establish a predictable application entry point and startup failure surface.
- Define module descriptor validation and duplicate-ID prevention.
- Establish Node unit tests and Playwright browser acceptance tests.
- Establish CI for syntax, unit, build and browser checks.
- Document architecture decisions, module boundaries and acceptance requirements.

## Explicitly out of scope
- Main navigation and routing (Module 01).
- Database implementation, IndexedDB repositories and migrations (Module 02).
- Library, book, edition, editor, Story Bible and AI functionality (Modules 03–18).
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
- `npm run check`: syntax checks for foundation entry points.
- `npm test`: Node built-in unit tests.
- `npm run build`: production bundle.
- `npm run test:browser`: Playwright Chromium startup acceptance test.
- GitHub Actions must pass all jobs before this module is accepted.

## Acceptance criteria
1. A clean checkout can install dependencies with `npm install`.
2. Syntax, unit tests and production build pass.
3. Browser acceptance confirms the application starts without page errors.
4. Module contract rejects malformed descriptors and duplicate IDs.
5. No API key, private credential or user manuscript is committed.
6. GitHub Actions runs on pushes and pull requests.
7. Module boundaries and out-of-scope responsibilities are documented.

## Completion rule
Module 00 is not complete until the CI run for its final commit passes all jobs. A green local run alone is insufficient.

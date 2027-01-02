# StoryForge

A mobile-first, browser-first writing and story-development PWA.

## Project status

StoryForge is being rebuilt from a clean repository, one verified module at a time.

- Completed: **Module 00 — Stabilization, foundation and mobile UI shell**
- Completed: **Module 01 — Core App and Navigation**
- Completed: **Module 02 — Storage and Data Management** (PRs #33/#34; final checks: 28 unit, 28 browser and 3 static-host tests passed)
- Initial platform: mobile-first web application / PWA
- Navigation shell: Home, Library, AI and Account bottom tabs
- Visual direction: black surfaces with electric-blue accents
- Architecture: JavaScript ES modules and Vite
- Persistence: version 6 IndexedDB repositories (including dedicated Notes), legacy localStorage/IndexedDB migration and recovery, relationship-aware versioned JSON backups, and a separate encrypted local API-key vault (Module 02 complete)
- Completed: **Module 03 — Library Management** (PR #36; 28 unit, 35 mobile browser and 5 static-host tests passed)
- Completed: **Module 04 — Book Overview** (PR #37; 31 unit, 41 mobile browser and 5 static-host tests passed)
- Completed: **Module 05 — Edition Management** (PR #38; 34 unit, 47 mobile browser and 5 static-host tests passed)
- Completed and merged: **Module 06 — Reading and Writing Modes** (PR #39; 40 unit, 53 mobile Chromium and 5 static-host tests passed; syntax check and production build passed)
- Completed and merged: **Module 07 — Story Bible** ([feature PR #42](https://github.com/shaikirfan129/StoryForge/pull/42), audit fix [PR #43](https://github.com/shaikirfan129/StoryForge/pull/43), latest fix merge `ef4702c2ca489b4bdafe69d184e26aad756d68c1`); post-merge CI passed 48 unit, 59 mobile Chromium and 6 static-host tests, syntax check and production build (run #141). GitHub Pages build/deploy succeeded (run #134). Includes the 12-section book-scoped canon workspace, structured entries, typed relationships, canon states, note-safe reference editing, search and backup relationship remapping. Release cache: `20270102-module07-story-bible-2`.
- Startup recovery hardening merged in [PR #40](https://github.com/shaikirfan129/StoryForge/pull/40): wait for async module initialization, show startup errors, and verify raw-static Pages behavior (40 unit, 53 mobile Chromium and 6 static-host tests passed on the fix).
- Startup cache-coherence fix merged in [PR #41](https://github.com/shaikirfan129/StoryForge/pull/41): the entry point, bootstrap and all four core feature-module imports share `20270101-module06-startup-3`. PR and post-merge CI passed (40 unit, 53 mobile Chromium and 6 static-host tests); GitHub Pages build and deploy succeeded.
- Completed: **Module 08 — Vihaan AI Architecture** ([PR #44](https://github.com/shaikirfan129/StoryForge/pull/44), audit hardening [PR #45](https://github.com/shaikirfan129/StoryForge/pull/45)); the shared Vihaan/Forge/SFIE/Prompt Manager/Model Manager pipeline is in place.
- Completed: **Module 09 — Vihaan Story Bible Maintenance** ([PR #51](https://github.com/shaikirfan129/StoryForge/pull/51), audit hardening [PR #53](https://github.com/shaikirfan129/StoryForge/pull/53)); audit post-merge CI passed 85 unit, 70 mobile Chromium and 6 static-host tests, syntax checks and production build (run #53287200787). GitHub Pages deployment #53287199750 succeeded. Includes evidence-verified proposals, author-controlled canon approvals/rejections, revision history, guarded reversals, shared manuscript-context normalization and safe workspace refresh. Release cache: `20270102-module09-audit-1`.
- Completed: **Module 10 — Word Count and Writing Activity** ([implementation PR #52](https://github.com/shaikirfan129/StoryForge/pull/52), event-timestamp audit [PR #54](https://github.com/shaikirfan129/StoryForge/pull/54)); final audit PR CI (run #193) and post-merge mainline CI (run #194) passed 86 unit, 70 mobile Chromium and 6 static-host tests, syntax checks and production build. GitHub Pages deployment #155 succeeded. Includes manuscript-derived chapter/book/edition totals, saved writing sessions, edit-timestamped daily/weekly trends, historical progress and editable book goals. Release cache: `20270102-module10-activity-dates-1`.
- Completed: **Module 11 — Notes Management** ([PR #55](https://github.com/shaikirfan129/StoryForge/pull/55), merged as `c8f01f574e040fca373886def8fd579d81a4f652`); final PR CI run [#53295189427](https://github.com/shaikirfan129/StoryForge/actions/runs/53295189427) passed 90 unit tests, 73 mobile Chromium tests and 6 static-host tests, syntax checks and production build. Adds independent general/book notes, character/location/plot/research categories, tags and full-text search, pinning and stable chapter/Story Bible links. Adds IndexedDB schema v6 notes store and relationship-aware backup/restore. Post-merge mainline CI run [#53295427441](https://github.com/shaikirfan129/StoryForge/actions/runs/53295427441) passed; GitHub Pages deployment [#157](https://github.com/shaikirfan129/StoryForge/actions/runs/53295426157) succeeded for the merged feature, and documentation deployment [#166](https://github.com/shaikirfan129/StoryForge/actions/runs/53295855510) succeeded. Release cache: `20270102-module11-notes-1`.
- AI provider direction: OpenRouter (Modules 08 and 17)
- Future Android packaging: Capacitor, after the web application is fully developed and verified

The shell includes preview destinations and Coming Soon states. These are navigation and layout scaffolds, not claims that the underlying writing, storage or AI features are implemented.

- Next milestone: **Module 12 — Planning and Productivity**

## Development

Requirements: Node.js 20 or newer.

```bash
npm install
npm run check
npm test
npm run test:browser
npm run build
npm run dev
```

The browser acceptance tests use a 390 × 844 mobile viewport and Playwright Chromium. Install Chromium with:

```bash
npx playwright install chromium
```

## Architecture

See [Module 00 specification](docs/modules/module-00.md), [Module 00 handoff](docs/handoff/module-00-handoff.md), [Module 01 specification](docs/modules/module-01.md), [Module 01 handoff](docs/handoff/module-01-handoff.md), [Module 02 specification](docs/modules/module-02.md), [Module 02 handoff](docs/handoff/module-02-handoff.md), [Module 03 specification](docs/modules/module-03.md), [Module 03 handoff](docs/handoff/module-03-handoff.md), [Module 04 specification](docs/modules/module-04.md), [Module 04 handoff](docs/handoff/module-04-handoff.md), [Module 05 specification](docs/modules/module-05.md), [Module 05 handoff](docs/handoff/module-05-handoff.md), [Module 06 specification](docs/modules/module-06.md), [Module 06 handoff](docs/handoff/module-06-handoff.md), [Module 07 specification](docs/modules/module-07.md), [Module 07 handoff](docs/handoff/module-07-handoff.md), [Module 08 specification](docs/modules/module-08.md), [Module 08 handoff](docs/handoff/module-08-handoff.md), [Module 09 specification](docs/modules/module-09.md), [Module 09 handoff](docs/handoff/module-09-handoff.md), [Module 10 specification](docs/modules/module-10.md), [Module 10 handoff](docs/handoff/module-10-handoff.md), [Module 11 specification](docs/modules/module-11.md), [Module 11 handoff](docs/handoff/module-11-handoff.md), and [architecture decisions](docs/architecture/decisions.md).

## Development rules

A module is not complete until its responsibilities, contracts, tests, acceptance criteria and handoff are verified. Preserve working functionality, avoid duplicate active implementations and keep data ownership explicit.

Do not add API keys, private credentials or manuscript content to source control. Defer Capacitor, APK packaging, native plugins and Android-specific integrations until web feature development is complete.

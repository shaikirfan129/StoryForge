# StoryForge

A mobile-first, browser-first writing and story-development PWA.

## Project status

StoryForge is being rebuilt from a clean repository, one verified module at a time.

- Current milestone: **Module 00 — Stabilization / Foundation**
- Architecture: JavaScript ES modules
- Initial platform: Progressive Web App
- Planned Android packaging: Capacitor
- Persistence direction: IndexedDB
- AI provider direction: OpenRouter (not implemented in Module 00)

## Development

Requirements: Node.js 20 or newer.

```bash
npm install
npm run check
npm test
npm run test:browser
npm run dev
```

The browser test requires Playwright Chromium. Install it with:

```bash
npx playwright install chromium
```

## Architecture

See [Module 00 specification](docs/modules/module-00.md) and [architecture decisions](docs/architecture/decisions.md).

## Development rule

A module is not complete until its responsibilities, contracts, tests, and acceptance criteria are documented and verified. Do not introduce duplicate active implementations or silently change another module's data ownership.

# StoryForge Architecture Decisions

## ADR-001 — Browser-first PWA
Use a mobile-first Progressive Web App as the first delivery target. Keep browser deployment simple and defer Capacitor packaging until the web application is stable.

## ADR-002 — JavaScript ES modules
Use native JavaScript ES modules with Vite for local development and production bundling. Avoid introducing a framework unless a concrete requirement justifies it.

## ADR-003 — Persistence boundary
IndexedDB is the planned source of truth for structured application data. Modules must access persistence through Module 02 repositories/services, not directly from UI components. Legacy localStorage migration is a Module 02 responsibility.

## ADR-004 — AI boundary
OpenRouter is the initial AI provider direction. Provider credentials remain local and are not committed to source control or included in ordinary book exports. AI provider orchestration belongs to Module 08; AI conversations and user-facing interaction belong to Module 16.

## ADR-005 — Module ownership
Each module owns its UI and business rules and exposes documented interfaces. Cross-module access must use public services, events or contracts. No module may reach into another module's private implementation.

## ADR-006 — Verification before integration
Every module must pass its own unit and browser acceptance tests plus the full regression suite before being treated as complete. A module is not ready merely because it builds.

## ADR-007 — Incremental replacement
Do not remove or relocate a legacy implementation until its replacement is implemented, verified and all imports/references have been updated. In this clean rebuild, no legacy runtime is being carried forward from the old main tree.

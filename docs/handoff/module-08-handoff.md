# Module 08 — Vihaan AI Architecture handoff

**Status:** Complete — PR #44 implementation and PR #45 audit hardening merged; acceptance and Pages deployment verified.  
**Branch:** `module-08/vihaan-ai-architecture`  
**Base:** `main` at `51fe6e30e3d22f5e65945c47a38e54d78008b742`  
**Feature:** Vihaan / Forge / SFIE shared AI foundation  
**Accepted PR head:** `0d83930c1dd7dc0b150c5d3d3c04b5d55e4f12fb`  
**Merge commit:** `2618b84adfc5958b0955649ff8778501d7952bff`

## Baseline

Module 07 is complete and merged. Module 02 already provides an encrypted local provider-key vault (`createApiKeyVault`) and Module 03/05/06/07 expose the book, edition, chapter and Story Bible contracts. The starting application did not have a shared provider request layer.

Module 08 is a service layer. Module 16 remains the owner of the conversation interface and chat-history persistence; Module 17 remains the owner of provider settings UI.

## Implemented in this branch

- `src/ai/`: shared architecture, Vihaan facade, Forge request/stream orchestration, SFIE context retrieval, Prompt Manager, Model Manager, token budget and normalised errors.
- `src/ai/providers/openrouter.js`: OpenRouter model catalogue, completion and SSE adapter.
- `src/app/bootstrap.js`: constructs one shared AI architecture and exposes it through runtime services; no model/network discovery is performed during startup.
- `tests/unit/ai-architecture.test.js`: coverage for scoped context, SFIE/prompt construction, OpenRouter requests/streaming, model persistence, fallback, token budgets and missing credentials.
- `tests/browser/static-hosting.spec.js`: asserts that the AI module loads on the raw static deployment.
- `docs/modules/module-08.md`: module contract and acceptance criteria.
- Cache release key: `20270102-module08-vihaan-ai-4`.

## Architectural decisions

- Feature modules call `runtime.ai.vihaan` or `runtime.ai.forge`; provider HTTP and streaming stay inside adapters.
- Provider keys are fetched from the existing encrypted vault. Module 08 does not duplicate credential storage.
- Model choices/catalogue are saved as non-secret Module 02 metadata.
- Book, chapter and Story Bible context is strictly book-scoped; edition and chapter ownership is checked.
- Module 08 never persists conversation messages. Module 16 owns AI history.
- A retryable error can use the configured fallback model. A stream will not switch models after emitting text.
- No provider call is required to mount the application or complete normal startup.

## Acceptance evidence

- **PR:** [#44 — Module 08: Vihaan AI Architecture](https://github.com/shaikirfan129/StoryForge/pull/44), merged by squash. Accepted PR head: `0d83930c1dd7dc0b150c5d3d3c04b5d55e4f12fb`. Merge commit: `2618b84adfc5958b0955649ff8778501d7952bff`.
- **PR CI:** [workflow run #148](https://github.com/shaikirfan129/StoryForge/actions/runs/53194543788) completed successfully. `npm run check` passed, unit tests 59/59 passed, `npm run build` passed, mobile Chromium tests 59/59 passed, and raw static-host tests 6/6 passed.
- **Mainline CI:** [workflow run #149](https://github.com/shaikirfan129/StoryForge/actions/runs/53194701986) completed successfully against the merge commit. Both unit/build and browser jobs passed with the same counts.
- **GitHub Pages for the original implementation:** [deployment #140](https://github.com/shaikirfan129/StoryForge/actions/runs/53194702037) completed successfully for merge commit `2618b84`.
- **Audit hardening PR:** [#45](https://github.com/shaikirfan129/StoryForge/pull/45), accepted head `98064e238784621fc2c7f098e74d4c6e9908713d`, squash merge `db71156c2a996e877a1378ccc3f3ea32354791e3`.
- **Audit CI:** [workflow run #151](https://github.com/shaikirfan129/StoryForge/actions/runs/53195775683) passed syntax checks, 63/63 unit tests, production build, 59/59 mobile Chromium tests and 6/6 raw static-host tests. It includes direct cancellation, concurrency, rate-limit classification and non-ASCII token estimation coverage.
- **Post-audit main CI:** [workflow run #152](https://github.com/shaikirfan129/StoryForge/actions/runs/53195945386) passed both jobs against merge commit `db71156` with the same counts.
- **Latest Pages deployment:** [deployment #142](https://github.com/shaikirfan129/StoryForge/actions/runs/53195943652) completed successfully for merge commit `db71156`.
- **Published app:** [Open StoryForge](https://shaikirfan129.github.io/StoryForge/?v=20270102-module08-vihaan-ai-4).

## Handoff to Module 09

Module 08 is complete. The shared runtime services are ready for subsequent AI feature modules. Module 16 remains the owner of AI conversation UI and durable conversation history; Module 17 remains the owner of provider settings and credential-management UI. The next planned milestone is Module 09 — Vihaan Story Bible Maintenance.

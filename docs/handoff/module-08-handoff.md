# Module 08 — Vihaan AI Architecture handoff

**Status:** Awaiting latest-head acceptance workflows. Do not merge until all required checks pass.  
**Branch:** `module-08/vihaan-ai-architecture`  
**Base:** `main` at `51fe6e30e3d22f5e65945c47a38e54d78008b742`  
**Feature:** Vihaan / Forge / SFIE shared AI foundation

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
- Cache release key: `20270102-module08-vihaan-ai-3`.

## Architectural decisions

- Feature modules call `runtime.ai.vihaan` or `runtime.ai.forge`; provider HTTP and streaming stay inside adapters.
- Provider keys are fetched from the existing encrypted vault. Module 08 does not duplicate credential storage.
- Model choices/catalogue are saved as non-secret Module 02 metadata.
- Book, chapter and Story Bible context is strictly book-scoped; edition and chapter ownership is checked.
- Module 08 never persists conversation messages. Module 16 owns AI history.
- A retryable error can use the configured fallback model. A stream will not switch models after emitting text.
- No provider call is required to mount the application or complete normal startup.

## Acceptance evidence

Pending latest-head CI and static-host browser workflows. No merge is authorised by this handoff until syntax check, unit tests, mobile Chromium tests, raw-static-host tests and production build all pass. If any workflow fails, inspect the failed job, fix the source and rerun the complete acceptance suite against the new head SHA.

## Follow-up after acceptance

Record the exact PR head SHA, workflow run IDs and test counts here. Merge only the accepted Module 08 PR. Then verify post-merge mainline CI and Pages deployment, update this handoff with the merge commit and published URL, and identify Module 09 as the next milestone.

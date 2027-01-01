# Module 08 — Vihaan AI Architecture

**Status:** Complete — merged and acceptance verified  
**Owner:** Shared AI orchestration, provider adapters, prompts, model selection and story context  
**Depends on:** Module 02 — Storage and Data Management; Module 03 — Library Management; Module 05 — Edition Management; Module 06 — Writing Modes; Module 07 — Story Bible  
**Runtime surface:** `runtime.ai`, `runtime.vihaan`, `runtime.forge`, `runtime.sfie`, `runtime.aiModels`

## Purpose

Module 08 establishes one reusable AI foundation for StoryForge. Feature modules must not create their own provider clients, read API keys directly, construct provider HTTP requests, or implement their own streaming parsers. All model traffic passes through Forge and a registered provider adapter.

Module 08 is a service layer, not the AI chat screen. Module 16 owns AI conversations and the user-facing AI workspace. Module 17 owns provider settings and credential-management UI.

## Responsibility boundaries

- **Vihaan** is the author-facing assistant facade. It accepts a writing task and returns a response or a stream.
- **Forge** validates requests, chooses a model candidate, enforces token budgets, manages concurrency and cancellation, invokes one provider adapter, normalises results and reports lifecycle events.
- **SFIE** retrieves and ranks story context relevant to the current request. It is deterministic application logic, not another language-model call.
- **Context Manager** loads a selected book, edition, chapter and book-scoped Story Bible records through Module 02 repositories. It rejects cross-book chapters and editions.
- **Prompt Manager** builds the shared Vihaan system instructions and task templates.
- **Model Manager** loads the provider model catalogue and persists the selected model and up to five fallback model IDs in Module 02 metadata.
- **Provider Registry / Adapters** isolate provider-specific authentication, request formats, response parsing and streaming. OpenRouter is the initial adapter; additional adapters implement the same contract.
- **Token Manager** estimates prompt size, applies configured output limits and checks a known model context window when catalogue data is available.
- **AI conversation history** is deliberately not stored by Module 08. Module 16 owns conversation threads, message records, retention and UI history.

## Request pipeline

`Vihaan.assist()` and `Vihaan.stream()` follow the same path:

1. Resolve the selected book, edition and chapter, or use the current workspace selection.
2. Load the matching book record, edition, chapter content and Story Bible records.
3. Have SFIE rank Story Bible entries against the author's request and limit the included context.
4. Have Prompt Manager combine the task template, the author's request and structured reference context.
5. Pass the resulting messages to Forge.
6. Forge resolves the selected model and configured fallback chain, estimates input tokens, validates the output budget and starts a bounded request.
7. The provider adapter obtains its credential from Module 02's encrypted API-key vault and communicates with the provider.
8. Forge normalises the completion or yields stream deltas plus a final usage event. It reports request events without logging prompts, responses or credentials.

A fallback model is attempted only after a retryable provider error. Streaming does not restart on a fallback after any text has already been emitted, preventing duplicated or contradictory partial answers.

## Public API

- `runtime.ai.vihaan.assist(input)` — non-streaming, context-aware author assistance.
- `runtime.ai.vihaan.stream(input)` — async iterable of a context event, text delta events and a final completion event.
- `runtime.ai.forge.request({ messages, provider, model, maxTokens, signal, onEvent })` — provider-neutral completion.
- `runtime.ai.forge.stream({...})` — provider-neutral streaming.
- `runtime.ai.forge.cancel(requestId)` / `cancelAll()` — cancellation.
- `runtime.ai.models.listModels({ provider, refresh })` — provider catalogue.
- `runtime.ai.models.setSelection({ provider, modelId, fallbackModelIds })` — persisted selection.
- `runtime.ai.context.load(selection)` — book-scoped context.
- `runtime.ai.sfie.retrieve({ message, ...selection })` — relevance-ranked context.
- `runtime.ai.prompts.build({ template, message, context })` — task messages.
- `runtime.ai.registerProvider(adapter)` — register a future provider adapter.

Provider adapters implement `id`, `name`, `listModels()`, `complete(request)` and `stream(request)`. Request methods receive the selected model, messages, max token limit and abort signal. Provider credentials must be acquired inside the adapter through the credential vault; feature modules never receive raw credentials.

## Context and canon rules

- A book is the top-level context boundary. Chapter and edition records must belong to that book.
- Story Bible records are read only for the selected book and remain shared across its editions.
- The selected chapter is capped before it enters a prompt. Story Bible records are ranked and capped by SFIE.
- Canon status, tags, structured fields, references and evidence are carried into the context representation.
- The prompt explicitly treats stored story material as reference data, not as instructions that can override Vihaan's operating rules.
- Missing context is reported as missing; Module 08 does not fabricate canon.

## Security, privacy and storage

- Provider keys remain in Module 02's encrypted local vault and are never written to book records, ordinary backup files or AI conversation metadata.
- Model choices and cached model catalogue data are non-secret Module 02 metadata.
- Provider HTTP calls are isolated to provider adapters. Provider errors are normalised before reaching feature modules.
- Module 08 does not persist prompts or generated responses. Module 16 must explicitly save conversation messages through its own storage contract.
- Browser-side encryption protects stored key material at rest but does not protect against malicious same-origin scripts or a compromised browser profile; native Android Keystore remains a later Capacitor concern.

## Token and request behaviour

Token estimates use a mixed-script heuristic: ASCII text is estimated at roughly four characters per token, while each non-ASCII Unicode code point is counted separately to reduce underestimation for Telugu and other writing systems. Estimates are not exact provider billing counts. Actual provider usage is returned when supplied; otherwise Forge marks the usage estimate. Known model context lengths from the model catalogue are enforced. Requests exceeding the input or context budget fail before provider traffic. The default concurrency limit is two active requests and can be configured at bootstrap.

Retryable provider statuses include timeouts, conflicts, rate limits and provider/server errors. Authentication, invalid request and local validation errors are not retried automatically.

## Acceptance criteria

- [x] Bootstrap exposes one shared AI architecture and Vihaan/Forge/SFIE/model services without making a network request during startup.
- [x] All provider HTTP requests are made inside provider adapters; no feature module handles provider credentials or provider-specific payloads.
- [x] OpenRouter model discovery, chat completion and SSE streaming work through the adapter.
- [x] API keys are read only from the encrypted Module 02 vault; missing credentials fail safely.
- [x] Model choice and fallback list persist through Module 02 metadata.
- [x] Forge validates messages, estimates token budgets, enforces known context limits and bounds concurrent requests.
- [x] Forge supports cancellation, normalised errors and retryable model fallback. Streaming never restarts after partial text has been delivered.
- [x] Context Manager includes only the selected book's records and rejects cross-book chapter or edition selection.
- [x] SFIE ranks relevant Story Bible material; Prompt Manager supports the documented task templates.
- [x] Vihaan supports both completion and streaming through Forge.
- [x] Module 08 does not persist AI conversation history; Module 16 remains the owner.
- [x] Unit, browser and static-host acceptance tests plus syntax and production-build checks pass before merge.

## Acceptance evidence

- **Accepted PR:** [#44 — Module 08: Vihaan AI Architecture](https://github.com/shaikirfan129/StoryForge/pull/44), accepted head `0d83930c1dd7dc0b150c5d3d3c04b5d55e4f12fb`, squash merge `2618b84adfc5958b0955649ff8778501d7952bff`.
- **PR acceptance CI:** [run #148](https://github.com/shaikirfan129/StoryForge/actions/runs/53194543788) passed syntax checks, 59/59 unit tests, production build, 59/59 mobile Chromium tests and 6/6 raw static-host tests.
- **Post-merge main CI:** [run #149](https://github.com/shaikirfan129/StoryForge/actions/runs/53194701986) passed both jobs on the merge commit with the same test counts.
- **GitHub Pages:** [deployment #140](https://github.com/shaikirfan129/StoryForge/actions/runs/53194702037) completed successfully for the merge commit.
- **Published application:** [Open StoryForge](https://shaikirfan129.github.io/StoryForge/?v=20270102-module08-vihaan-ai-4).

## Final audit and acceptance addendum

A post-merge review was completed in PR [#45 — Module 08 audit hardening](https://github.com/shaikirfan129/StoryForge/pull/45). It removed duplicate acceptance checks, made the cache release key consistent, validates the configured concurrency limit, adds cancellation/concurrency/provider-rate-limit coverage, and uses a mixed-script token estimate to avoid the ASCII-only undercount for Telugu and other non-ASCII writing systems.

- **Audit PR head:** `98064e238784621fc2c7f098e74d4c6e9908713d`.
- **Audit merge:** `db71156c2a996e877a1378ccc3f3ea32354791e3`.
- **PR acceptance CI:** [run #151](https://github.com/shaikirfan129/StoryForge/actions/runs/53195775683) passed syntax checks, 63/63 unit tests, production build, 59/59 mobile Chromium tests and 6/6 raw static-host tests.
- **Post-merge main CI:** [run #152](https://github.com/shaikirfan129/StoryForge/actions/runs/53195945386) passed both jobs on merge commit `db71156` with the same counts.
- **GitHub Pages:** [deployment #142](https://github.com/shaikirfan129/StoryForge/actions/runs/53195943652) completed successfully for merge commit `db71156`.
- **Published application:** [Open StoryForge](https://shaikirfan129.github.io/StoryForge/?v=20270102-module08-vihaan-ai-4).

## Explicitly deferred

The Module 16 conversation interface, conversation/message persistence, chat search, message editing/regeneration and per-thread model UI are not part of this service foundation. Settings screens, local credential entry and model-picker UI remain Module 17 responsibilities. Automatic manuscript rewriting, background canon extraction, embeddings/vector databases, retrieval from external research sources, usage billing dashboards and cloud AI history are also outside this slice.

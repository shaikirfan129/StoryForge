# StoryForge — Forge / SFIE architecture

## Product identity
- StoryForge: writing workspace and local story library.
- Vihaan: user-facing AI identity.
- Forge / StoryForge Intelligence Engine (SFIE): modular browser-side task router, context builder and provider adapter.

## Deployment boundary
- GitHub repository: source of truth.
- GitHub Pages: static PWA hosting.
- OpenRouter: external model inference API.
- User API key: stored locally through `api-key-storage.js`; read only at request time.
- No Cloudflare, custom server, Worker, D1, Pages Function or server-side secret in this architecture.

## Module boundaries 
 
### Vihaan — `vihaan.js` 
- Owns the Vihaan assistant identity and behavior contract. 
- Interprets author-facing actions: ask, suggest, continue and improve. 
- Coordinates book-aware writing requests and Story Bible extraction. 
- Receives book/chapter/key/model access through injected dependencies; it does not own storage or provider credentials. 
- Returns proposed text and structured Story Bible drafts; the UI controls preview, insertion and author approval. 
 
### Forge / SFIE — `forge-core.js` 
- Reusable intelligence engine, task router, context builder and OpenRouter transport. 
- Knows capability/task types, not the StoryForge UI or Vihaan-specific state. 
 
## Current Forge core
`forge-core.js` exposes `window.StoryForge.Forge`. `vihaan.js` exposes `window.StoryForge.Vihaan.create(dependencies)`, returning `run()` and `buildStoryBible()` workflows.
- `route(task, instruction)`: selects a task/capability prompt.
- `buildContext(book, chapter)`: builds bounded context from metadata, Story Bible and manuscript chapters.
- `request(options)`: sends a model-neutral chat-completions request through OpenRouter with timeout, size limits, structured errors and empty-response validation.
- `run(options)`: convenience method combining context construction and provider request.

Current task routes: ask, suggest, continue, improve, draft, edit, continuity, summarize and bible.
Capabilities currently represented in prompts: assistant, writer, editor, continuity and archivist.

## Author-control guarantees
- Manuscript content is never overwritten automatically.
- AI output must be reviewed and inserted by the author.
- Story Bible generation is a draft; applying it fills only currently empty sections.
- Context is bounded before transmission. The entire library is not sent; only the open book and its chapters are included.
- API keys are not logged, rendered in responses, exported in backups or committed to the repository.

## Limitations and next development
This is the first modular foundation, not a completed multi-agent system.
1. Add dedicated Writer and Editor workflows with revision history and before/after diff.
2. Build Continuity Guardian reports with evidence references to chapter and Story Bible sections.
3. Build Archivist proposals with source provenance and author approval before canon changes.
4. Add separate session, project and global memory stores with explicit scope.
5. Add Character Profile and CRF retrieval with adaptation/session separation.
6. Add regression tests for context boundaries, task routing, provider errors and canon-preservation behavior.
7. Implement and test the native Capacitor Android Keystore bridge before claiming APK key security.

## Testing note
A successful local key save is not proof that OpenRouter accepts the key. Verify with an actual request using the user's own key and a configured model. Requests may incur provider charges.


## Browser application module layout

The application now starts at `src/main.js`, which imports the existing storage, Forge, Vihaan and audio modules in an explicit order before loading `src/core/app.js`. The HTML contains no inline application script. This is a native ES-module migration with no bundler and no change to the GitHub Pages deployment model.

Feature modules are separated under `src/modules/`: library persistence and views, editor content safety, document import, backup management and orchestration, account API-key settings, PWA lifecycle, Vihaan book workflows and direct chat. `src/core/app.js` composes these services and currently retains some screen-level DOM event wiring; that UI wiring is the remaining cleanup area. Keep the existing `storyforge.library.v1` localStorage key and version-1 backup format compatible throughout; never reset or rewrite user manuscripts as part of refactoring.

# StoryForge

A mobile-first, installable story-writing PWA with a browser-side Forge / SFIE AI engine. GitHub Pages hosts the static app; OpenRouter supplies model inference. No Cloudflare service or custom backend server is used.

## Features in this edition

- Standalone books and series library
- Multiple manuscript editions per book with independent chapters
- Edition switching, default opening edition, rename, archive/restore and safe deletion
- Shared book-level Story Bible, Notes and Planner across editions
- Create and edit story details
- Chapter-based writing and reading views
- 12-section Story Bible for canon and continuity notes
- Local autosave in IndexedDB with a compatibility copy under the existing browser storage key
- Import TXT and HTML stories
- Import and export JSON library backups
- PWA manifest and offline service-worker shell
- Native ES-module entry point (`src/main.js`) and application coordinator (`src/core/app.js`)
- Dedicated `vihaan.js` assistant module for identity, author intent and book-aware workflows
- `forge-core.js` engine for provider transport, task routing and bounded context
- Task routing for ask, suggest, continue, draft, edit, improve, continuity review and archival summary
- Bounded Story Bible + manuscript context builder
- Shared OpenRouter provider adapter with timeout, request-size checks and readable error handling
- Story Bible extraction through the Archivist task
- Responsive mobile-first interface using the StoryForge monochrome and warm-gold palette

## Modular source layout

- `index.html`: application markup and styles; no embedded application logic.
- `src/main.js`: explicit ES-module entry point and dependency loading order.
- `src/core/app.js`: application composition layer and feature lifecycle coordination.
- `src/core/navigation.js`: centralized Home, Library, AI and Account navigation, view visibility, accessible active-state updates and delegated navigation events.
- `src/modules/storage/indexed-db.js`: small IndexedDB adapter for application data.
- `src/modules/library/store.js`: library repository, legacy localStorage migration, compatibility mirror and recovery handling.
- `src/modules/library/views.js`: Home and Library rendering and interactions.
- `src/modules/library/catalog.js`: pure Library search, status filtering, sorting and status-count helpers.
- `src/modules/library/edition-manager.js`: edition creation, active/default selection, metadata editing, archive/restore, safe deletion and edition summaries.
- `src/modules/editor/content.js`: safe rich-text rendering, cover validation, text conversion and backup record validation.
- `src/modules/import-export/document-importer.js`: TXT, HTML, RTF, DOCX, PDF, EPUB and ODT extraction.
- `src/modules/import-export/backup-manager.js`: versioned backup creation, validation and ID collision handling.
- `src/modules/import-export/controller.js`: import/export UI and workflow orchestration.
- `src/modules/account/api-key-settings.js`: OpenRouter key settings UI and local storage workflow.
- `src/modules/ai/vihaan-assistant.js`: book-aware Vihaan actions and Story Bible workflow.
- `src/modules/ai/direct-chat.js`: direct Vihaan chat and selected-manuscript context.
- `src/modules/pwa/lifecycle.js`: service-worker registration and install prompt lifecycle.
- `api-key-storage.js`, `forge-core.js`, `vihaan.js`, and `audio/`: reusable storage, AI, assistant, and narration modules retained at their current URLs during this compatibility phase.

This is a no-build native ES-module structure. It keeps GitHub Pages deployment static and avoids a Vite/build dependency. The application composition file still owns some DOM event wiring and screen transitions; the domain services and AI workflows are separated into feature modules. The remaining UI controllers can be further decomposed without changing the public data format.

## Code style

StoryForge uses descriptive names, focused functions, consistent formatting and comments that explain non-obvious decisions. Every module follows the same readability, compatibility and regression-testing rules in [docs/CODE_STYLE.md](docs/CODE_STYLE.md).

## Deploy with GitHub Pages

1. Open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select **main** and **/(root)**, then save.
4. Open the published HTTPS URL and use Chrome's **Install app** or **Add to Home screen** option.

GitHub Pages is available for public repositories on GitHub Free. Private-repository Pages hosting requires an eligible paid plan. A published Pages site is publicly accessible unless private site access controls are available and enabled.

## Local data and backups

Stories are stored on this device in IndexedDB. StoryForge also maintains the existing `storyforge.library.v1` browser-storage key as a compatibility copy. On startup, the app compares saved timestamps and uses the newest valid copy. Older localStorage-only libraries migrate automatically. If browser data is unreadable and no valid IndexedDB copy exists, StoryForge opens with a recovery warning while leaving the original stored value untouched. It will not replace that value unless a recovery copy can be made or IndexedDB successfully stores the new data. Export a JSON backup regularly, especially before clearing browser data or switching phones. Daily writing goals and history retain their existing `storyforge.goals.v1` storage key. OpenRouter API keys remain in their separate secure-settings store and are never included in story backups.

## AI architecture

- Vihaan is the user-facing assistant identity. Forge / SFIE is the browser-side intelligence engine.
- `forge-core.js` contains task routing, bounded story-context construction, capability prompts and the OpenRouter provider adapter.
- The PWA reads the user-supplied key from `api-key-storage.js` only when an AI request is made. The key is not included in source code or backups.
- Requests go directly from the browser to OpenRouter over HTTPS. GitHub Pages serves static files only. There is no Cloudflare Worker, D1 database, Pages Function or custom backend.
- AI responses are previewed before the author inserts them into a chapter. Story Bible extraction fills only empty sections after author approval.
- IndexedDB is persistence, not strong protection against same-origin script injection or device compromise.

Vihaan and Forge are separate modules: `vihaan.js` owns Vihaan’s identity, author-facing workflows and Story Bible orchestration; `forge-core.js` is the reusable intelligence engine and OpenRouter adapter. The first modular foundation is not the finished multi-agent roadmap. Dedicated revision history/diffs, evidence-linked continuity reports, author-approved canon proposals, persistent memory, character/CRF retrieval and the Android Keystore bridge remain follow-up work. See `FORGE_ARCHITECTURE.md`.

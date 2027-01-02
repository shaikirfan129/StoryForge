# Module 03 — Library Management Handoff

**Status:** Accepted and merged — [PR #36](https://github.com/shaikirfan129/StoryForge/pull/36)  
**Branch:** `module-03-library-mainline` (merged)  
**Base:** Current `main` after Module 02 compatibility merge `68dc627a3a3d67181c0151a3557f53898aa8783b` and GitHub Pages startup fix `0ea686fba106ca89b1f67ee0631c3e8c8104ebd6`  
**Merge:** `35896f5da67c5cfeab7edaac1fa4a2295ef353ed`

## Delivered in the branch

- Module 03 library module registered through the existing Module 01 registry.
- Book and series CRUD metadata flows through Module 02 repositories.
- Search, combined status/genre/series filters and sort options.
- Book-level detail route with links to reserved chapters, editions, Story Bible and notes/planner destinations.
- Soft delete/Trash and restore for books to preserve downstream content.
- Transactional series deletion that detaches linked books rather than deleting them.
- Mobile-first styles for the Library collection, cards, editor forms and detail view.
- Local cover upload (JPG, PNG, WebP) with an immediate preview, browser-side resize/compression, and offline persistence; URL entry remains optional.
- Browser acceptance coverage for creation, edit, relationship changes, search/filter/sort, safe Trash, series deletion, reload persistence and associated data preservation.

## Storage and data ownership

All book and series records use `runtime.storage.repository('books')` and `runtime.storage.repository('series')`. Chapter, edition and Story Bible records are not stored inside the book record by Module 03 and are never rewritten by Library metadata forms.

The service merges edits into the existing book record to preserve fields owned by other modules. A book deletion is a soft delete: `deletedAt` is set, and the Trash view provides restoration. Deleting a series detaches its books transactionally.

## Shared context for later modules

The Module 01 runtime exposes the Module 03 controller at `runtime.library`:

- `getActiveBookId()`
- `getActiveBook()`
- `openBook(id)`
- `refresh()`

Modules 04–07 should use this contract for book context and use Module 02 repositories for their own records. They must not place chapters or edition data back inside the book metadata object.

## Verification

Acceptance tests are authored in:
- `tests/browser/library.spec.js` (including local cover upload, preview, persistence and reload coverage)
- Existing regression suites: `tests/browser/foundation.spec.js`, `tests/browser/storage.spec.js`, and `tests/browser/static-hosting.spec.js`

Run:
```bash
npm install
npm run check
npm test
npm run test:browser
npm run test:browser:static
npm run build
```

Latest-head PR CI is verified in run #65 (`52906042545`): both jobs succeeded. The run passed 28/28 unit tests, 35/35 mobile Chromium browser tests and 5/5 static-host browser tests, along with syntax checks and the production build.

## Next module

Module 04 — Book Overview is next. It can replace the future-facing book workspace link with the dedicated overview experience while consuming `runtime.library.getActiveBook()`.


## Final merge record

- PR #36: https://github.com/shaikirfan129/StoryForge/pull/36
- Tested PR head: `b610114a089a0fdd333c288475369b4d04ff2435`
- Squash merge: `35896f5da67c5cfeab7edaac1fa4a2295ef353ed`
- Latest-head CI run #65 (`52906042545`): 28 unit, 35 mobile Chromium and 5 static-host tests passed; syntax checks and production build passed.


## Local cover upload follow-up

The Library book form accepts either an image URL or a local image file. Local JPG, PNG and WebP files up to 12 MB are decoded in the browser, resized and converted to a JPEG image capped at 1.4 MB before the data URL is saved in the Module 02 book store. This keeps book covers available offline and avoids sending image files to a server. The URL field is retained as an alternative; selecting a local image takes precedence for that save. The shared Module 01 shell now delegates native change events so Module 03 can preview the selected file without replacing the form and clearing the browser's file selection.

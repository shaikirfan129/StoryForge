# Module 03 — Library Management Handoff

**Status:** Implementation in progress; acceptance validation pending  
**Branch:** `module-03-library-mainline`  
**Base:** Current `main` after Module 02 compatibility merge `68dc627a3a3d67181c0151a3557f53898aa8783b` and GitHub Pages startup fix `0ea686fba106ca89b1f67ee0631c3e8c8104ebd6`

## Delivered in the branch

- Module 03 library module registered through the existing Module 01 registry.
- Book and series CRUD metadata flows through Module 02 repositories.
- Search, combined status/genre/series filters and sort options.
- Book-level detail route with links to reserved chapters, editions, Story Bible and notes/planner destinations.
- Soft delete/Trash and restore for books to preserve downstream content.
- Transactional series deletion that detaches linked books rather than deleting them.
- Mobile-first styles for the Library collection, cards, editor forms and detail view.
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
- `tests/browser/library.spec.js`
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

Record the exact latest-head workflow run, test counts and merge SHA here after CI passes. Do not mark Module 03 complete based on the existence of UI screens or a successful build alone.

## Next module

After Module 03 is accepted, Module 04 — Book Overview can replace the future-facing book workspace links with the dedicated book overview experience while consuming `runtime.library.getActiveBook()`.

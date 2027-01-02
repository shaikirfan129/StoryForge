import { test, expect } from '@playwright/test';

async function createDatabase(page, prefix = 'storyforge-storage-test') {
  return page.evaluate(prefix => prefix + '-' + crypto.randomUUID(), prefix);
}

async function deleteDatabase(page, name) {
  await page.evaluate(name => new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database deletion was blocked.'));
  }), name);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
});

test('uses a versioned IndexedDB schema and rejects incomplete records', async ({ page }) => {
  const name = await createDatabase(page);
  const result = await page.evaluate(async name => {
    const { createStorageService, DATA_STORES } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    const database = await storage.open();
    let rejected = false;
    try { await storage.repository('books').put({ id: 'incomplete' }); }
    catch { rejected = true; }
    const stores = [...database.objectStoreNames];
    await storage.close();
    return { version: database.version, stores, expected: DATA_STORES, rejected };
  }, name);
  expect(result.version).toBe(6);
  expect(result.stores).toEqual(expect.arrayContaining(['books', 'series', 'chapters', 'editions', 'storyBible', 'storyBibleProposals', 'storyBibleRevisions', 'writingSessions', 'notes', 'recovery', 'metadata']));
  expect(result.rejected).toBe(true);
  await deleteDatabase(page, name);
});


test('stores proposals, canon records and revisions in one validated Module 09 batch', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-module09-batch');
  const result = await page.evaluate(async name => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    const proposal = {
      id: 'proposal-1', bookId: 'book-1', sourceChapterId: 'chapter-1',
      kind: 'new-entry', title: 'Mira Khan', status: 'pending',
    };
    const entry = {
      id: 'entry-1', bookId: 'book-1', section: 'characters', title: 'Mira Khan',
      canonStatus: 'provisional',
    };
    const revision = {
      id: 'revision-1', bookId: 'book-1', targetEntryId: 'entry-1', action: 'created',
      beforeSnapshot: null, afterSnapshot: entry,
    };
    await storage.batchWrite({
      puts: [
        { storeName: 'storyBibleProposals', record: proposal },
        { storeName: 'storyBible', record: entry },
        { storeName: 'storyBibleRevisions', record: revision },
      ],
    });
    let invalidRejected = false;
    try {
      await storage.batchWrite({
        puts: [
          { storeName: 'storyBible', record: { id: 'entry-2', bookId: 'book-1', title: 'Must not partially write' } },
          { storeName: 'storyBibleRevisions', record: { id: 'revision-2', bookId: 'book-1', targetEntryId: 'entry-2', action: 'unrecognised' } },
        ],
      });
    } catch { invalidRejected = true; }
    const entries = await storage.repository('storyBible').getAll();
    const proposals = await storage.repository('storyBibleProposals').getAll();
    const revisions = await storage.repository('storyBibleRevisions').getAll();
    const database = await storage.open();
    const snapshot = {
      version: database.version,
      proposals: proposals.map(item => item.id),
      entries: entries.map(item => item.id),
      revisions: revisions.map(item => item.id),
      invalidRejected,
    };
    await storage.close();
    return snapshot;
  }, name);
  expect(result.version).toBe(6);
  expect(result.proposals).toEqual(['proposal-1']);
  expect(result.entries).toEqual(['entry-1']);
  expect(result.revisions).toEqual(['revision-1']);
  expect(result.invalidRejected).toBe(true);
  await deleteDatabase(page, name);
});


test('backup restore remaps writing-session book, edition and chapter references', async ({ page }) => {
  const sourceName = await createDatabase(page, 'storyforge-session-backup-source');
  const targetName = await createDatabase(page, 'storyforge-session-backup-target');
  const result = await page.evaluate(async ({ sourceName, targetName }) => {
    const { createStorageService, createBackupService } = await import('/src/storage/index.js');
    const source = createStorageService({ databaseName: sourceName });
    await source.repository('books').put({ id: 'book-1', title: 'Source Book' });
    await source.repository('editions').put({ id: 'edition-1', bookId: 'book-1', title: 'English' });
    await source.repository('chapters').put({
      id: 'chapter-1', bookId: 'book-1', editionId: 'edition-1', title: 'Chapter One',
    });
    await source.repository('writingSessions').put({
      id: 'session-1', bookId: 'book-1', editionId: 'edition-1', chapterId: 'chapter-1',
      chapterTitle: 'Chapter One', startedAt: '2027-01-02T09:00:00.000Z',
      lastActivityAt: '2027-01-02T09:15:00.000Z', endedAt: '2027-01-02T09:15:00.000Z',
      durationSeconds: 900, wordsAdded: 140, wordsRemoved: 12, netWords: 128,
      editCount: 4, status: 'completed',
    });
    const backup = await createBackupService(source).exportBackup();

    const target = createStorageService({ databaseName: targetName });
    await target.repository('books').put({ id: 'book-1', title: 'Existing Book' });
    await target.repository('editions').put({ id: 'edition-1', bookId: 'book-1', title: 'Existing edition' });
    await target.repository('chapters').put({
      id: 'chapter-1', bookId: 'book-1', editionId: 'edition-1', title: 'Existing chapter',
    });
    await target.repository('writingSessions').put({
      id: 'session-1', bookId: 'book-1', editionId: 'edition-1', chapterId: 'chapter-1',
      chapterTitle: 'Existing session', startedAt: '2027-01-01T09:00:00.000Z', status: 'completed',
    });
    const report = await createBackupService(target).importBackup(backup);
    const books = await target.repository('books').getAll();
    const editions = await target.repository('editions').getAll();
    const chapters = await target.repository('chapters').getAll();
    const sessions = await target.repository('writingSessions').getAll();
    const importedBook = books.find(record => record.id !== 'book-1');
    const importedEdition = editions.find(record => record.id !== 'edition-1');
    const importedChapter = chapters.find(record => record.id !== 'chapter-1');
    const importedSession = sessions.find(record => record.id !== 'session-1');
    const snapshot = {
      remapped: report.remapped.length,
      importedCount: report.imported.writingSessions,
      sessionBookId: importedSession?.bookId,
      sessionEditionId: importedSession?.editionId,
      sessionChapterId: importedSession?.chapterId,
      importedBookId: importedBook?.id,
      importedEditionId: importedEdition?.id,
      importedChapterId: importedChapter?.id,
      wordsAdded: importedSession?.wordsAdded,
      status: importedSession?.status,
    };
    await source.close();
    await target.close();
    return snapshot;
  }, { sourceName, targetName });
  expect(result.remapped).toBe(4);
  expect(result.importedCount).toBe(1);
  expect(result.sessionBookId).toBe(result.importedBookId);
  expect(result.sessionEditionId).toBe(result.importedEditionId);
  expect(result.sessionChapterId).toBe(result.importedChapterId);
  expect(result.wordsAdded).toBe(140);
  expect(result.status).toBe('completed');
  await deleteDatabase(page, sourceName);
  await deleteDatabase(page, targetName);
});

test('upgrades the previous StoryForge records database and migrates nested book content', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-v1-legacy-db');
  const result = await page.evaluate(async name => {
    const oldLibrary = {
      version: 1,
      updatedAt: Date.now() + 10000,
      data: {
        books: [{
          id: 'legacy-novel',
          title: 'IndexedDB Legacy Novel',
          kind: 'standalone',
          author: 'Legacy Author',
          chapters: [{ id: 'mirror-chapter', title: 'Mirror', text: '<p>Mirror chapter</p>' }],
          editions: [
            { id: 'legacy-edition-one', name: 'First Edition', chapters: [
              { id: 'legacy-chapter-one', title: 'Chapter One', text: '<p>First edition text</p>' },
            ] },
            { id: 'legacy-edition-two', name: 'Second Edition', chapters: [
              { id: 'legacy-chapter-two', title: 'Chapter Two', text: '<p>Second edition text</p>' },
            ] },
          ],
          bible: { Identity: 'The protagonist is Vihaan.', Setting: 'Rainford City.' },
          notes: [{ id: 'note-1', text: 'Keep this note.' }],
        }],
      },
    };
    const oldDb = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('records');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = oldDb.transaction('records', 'readwrite');
      transaction.objectStore('records').put(oldLibrary, 'library');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    oldDb.close();

    localStorage.setItem('storyforge.library.v1', JSON.stringify({
      books: [{ id: 'legacy-novel', title: 'Stale localStorage copy', chapters: [] }],
    }));
    localStorage.setItem('storyforge.library.updated-at.v1', String(Date.now() - 10000));

    const { createStorageService, migrateLegacyLocalStorage } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    const migration = await migrateLegacyLocalStorage({ storage });
    const database = await storage.open();
    const book = await storage.repository('books').get('legacy-novel');
    const chapters = await storage.repository('chapters').getAll();
    const editions = await storage.repository('editions').getAll();
    const bibles = await storage.repository('storyBible').getAll();
    const oldRecord = await new Promise((resolve, reject) => {
      const transaction = database.transaction('records', 'readonly');
      const request = transaction.objectStore('records').get('library');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const output = {
      dbVersion: database.version,
      hasLegacyRecordsStore: database.objectStoreNames.contains('records'),
      bookTitle: book?.title,
      hasNestedChapters: Object.hasOwn(book ?? {}, 'chapters'),
      hasNestedEditions: Object.hasOwn(book ?? {}, 'editions'),
      hasNestedBible: Object.hasOwn(book ?? {}, 'bible'),
      author: book?.author,
      notes: book?.notes?.length,
      chapters: chapters.map(chapter => ({ id: chapter.id, editionId: chapter.editionId, text: chapter.text })),
      editions: editions.map(edition => ({ id: edition.id, title: edition.title })),
      bibleSections: bibles[0]?.sections,
      migrationSource: migration.legacyLibrarySource,
      oldRecordStillExists: oldRecord?.data?.books?.[0]?.id === 'legacy-novel',
      localStorageStillExists: localStorage.getItem('storyforge.library.v1') !== null,
    };
    await storage.close();
    return output;
  }, name);

  expect(result.dbVersion).toBe(6);
  expect(result.hasLegacyRecordsStore).toBe(true);
  expect(result.bookTitle).toBe('IndexedDB Legacy Novel');
  expect(result.hasNestedChapters).toBe(false);
  expect(result.hasNestedEditions).toBe(false);
  expect(result.hasNestedBible).toBe(false);
  expect(result.author).toBe('Legacy Author');
  expect(result.notes).toBe(1);
  expect(result.chapters).toEqual(expect.arrayContaining([
    { id: 'legacy-chapter-one', editionId: 'legacy-edition-one', text: '<p>First edition text</p>' },
    { id: 'legacy-chapter-two', editionId: 'legacy-edition-two', text: '<p>Second edition text</p>' },
  ]));
  expect(result.editions).toEqual(expect.arrayContaining([
    { id: 'legacy-edition-one', title: 'First Edition' },
    { id: 'legacy-edition-two', title: 'Second Edition' },
  ]));
  expect(result.bibleSections).toEqual({ Identity: 'The protagonist is Vihaan.', Setting: 'Rainford City.' });
  expect(result.migrationSource).toBe('storyforge-data/records:library');
  expect(result.oldRecordStillExists).toBe(true);
  expect(result.localStorageStillExists).toBe(true);
  await deleteDatabase(page, name);
});

test('book and chapter records survive a full browser reload', async ({ page }) => {
  const name = await createDatabase(page);
  await page.evaluate(async name => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    await storage.repository('books').put({
      id: 'reload-book', title: 'Survives Reload', createdAt: new Date().toISOString(),
    });
    await storage.repository('chapters').put({
      id: 'reload-chapter', bookId: 'reload-book', title: 'Persistent Chapter',
    });
  }, name);

  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  const result = await page.evaluate(async name => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    const book = await storage.repository('books').get('reload-book');
    const chapter = await storage.repository('chapters').get('reload-chapter');
    await storage.close();
    return { book: book?.title, chapter: chapter?.title, chapterBookId: chapter?.bookId };
  }, name);
  expect(result).toEqual({
    book: 'Survives Reload',
    chapter: 'Persistent Chapter',
    chapterBookId: 'reload-book',
  });
  await deleteDatabase(page, name);
});

test('migrates supported legacy localStorage records once and quarantines malformed data', async ({ page }) => {
  const name = await createDatabase(page);
  const result = await page.evaluate(async name => {
    localStorage.setItem('storyforge.library.v1', JSON.stringify({
      books: [{ id: 'legacy-book', title: 'Legacy Book' }],
      chapters: [{ id: 'legacy-chapter', bookId: 'legacy-book', title: 'Legacy Chapter' }],
    }));
    localStorage.setItem('storyforge.books.v1', '{malformed json');
    localStorage.setItem('storyforge.editions.v1', JSON.stringify({ unexpected: [] }));
    const { createStorageService, migrateLegacyLocalStorage } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    const first = await migrateLegacyLocalStorage({ storage });
    const second = await migrateLegacyLocalStorage({ storage });
    const book = await storage.repository('books').get('legacy-book');
    const chapter = await storage.repository('chapters').get('legacy-chapter');
    const recovered = await storage.repository('recovery').getAll();
    await storage.close();
    return {
      first,
      second,
      book: book?.title,
      chapter: chapter?.title,
      recoveredCount: recovered.length,
      originalPreserved: localStorage.getItem('storyforge.library.v1') !== null,
      malformedPreserved: localStorage.getItem('storyforge.books.v1') === '{malformed json',
      unsupportedPreserved: localStorage.getItem('storyforge.editions.v1') === JSON.stringify({ unexpected: [] }),
    };
  }, name);
  expect(result.first.migrated).toBe(true);
  expect(result.first.imported.books).toBe(1);
  expect(result.first.imported.chapters).toBe(1);
  expect(result.second.alreadyMigrated).toBe(true);
  expect(result.book).toBe('Legacy Book');
  expect(result.chapter).toBe('Legacy Chapter');
  expect(result.recoveredCount).toBe(2);
  expect(result.originalPreserved).toBe(true);
  expect(result.malformedPreserved).toBe(true);
  expect(result.unsupportedPreserved).toBe(true);
  await deleteDatabase(page, name);
});

test('normalises nested legacy localStorage books into chapters, editions and Story Bible records', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-nested-local-test');
  const result = await page.evaluate(async name => {
    localStorage.setItem('storyforge.library.v1', JSON.stringify({
      books: [{
        id: 'local-novel',
        title: 'Local Legacy Novel',
        chapters: [{ id: 'local-chapter', title: 'First Chapter', text: '<p>Body</p>' }],
        bible: { Character: 'Mira' },
      }],
    }));
    const { createStorageService, migrateLegacyLocalStorage } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    const migration = await migrateLegacyLocalStorage({ storage });
    const book = await storage.repository('books').get('local-novel');
    const chapters = await storage.repository('chapters').getAll();
    const bible = await storage.repository('storyBible').getAll();
    await storage.close();
    return {
      bookTitle: book?.title,
      chapter: chapters[0],
      bibleSections: bible[0]?.sections,
      imported: migration.imported,
    };
  }, name);
  expect(result.bookTitle).toBe('Local Legacy Novel');
  expect(result.chapter).toMatchObject({
    id: 'local-chapter',
    bookId: 'local-novel',
    title: 'First Chapter',
    text: '<p>Body</p>',
  });
  expect(result.bibleSections).toEqual({ Character: 'Mira' });
  expect(result.imported.books).toBe(1);
  expect(result.imported.chapters).toBe(1);
  expect(result.imported.storyBible).toBe(1);
  await deleteDatabase(page, name);
});

test('retries interrupted legacy migration without duplicating generated IDs or recovery entries', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-migration-retry');
  const result = await page.evaluate(async name => {
    localStorage.setItem('storyforge.library.v1', JSON.stringify({
      books: [{
        title: 'Book Without Legacy ID',
        chapters: [{ title: 'Chapter Without Legacy ID', text: 'Preserve me.' }],
      }, {
        id: 'invalid-book',
        title: '',
      }],
    }));
    const { createStorageService, migrateLegacyLocalStorage } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    const interruptedStorage = {
      ...storage,
      setMetadata: async () => { throw new Error('Simulated interrupted completion marker.'); },
    };
    let interrupted = false;
    try {
      await migrateLegacyLocalStorage({ storage: interruptedStorage });
    } catch { interrupted = true; }
    const firstBooks = await storage.repository('books').getAll();
    const firstChapters = await storage.repository('chapters').getAll();
    const firstRecovery = await storage.repository('recovery').getAll();
    const retry = await migrateLegacyLocalStorage({ storage });
    const secondBooks = await storage.repository('books').getAll();
    const secondChapters = await storage.repository('chapters').getAll();
    const secondRecovery = await storage.repository('recovery').getAll();
    await storage.close();
    return {
      interrupted,
      firstCounts: [firstBooks.length, firstChapters.length, firstRecovery.length],
      secondCounts: [secondBooks.length, secondChapters.length, secondRecovery.length],
      idsStable: firstBooks[0]?.id === secondBooks[0]?.id &&
        firstChapters[0]?.id === secondChapters[0]?.id &&
        firstRecovery[0]?.id === secondRecovery[0]?.id,
      chapterBookId: secondChapters[0]?.bookId,
      bookId: secondBooks[0]?.id,
      retrySkipped: retry.skipped,
    };
  }, name);
  expect(result.interrupted).toBe(true);
  expect(result.firstCounts).toEqual([1, 1, 1]);
  expect(result.secondCounts).toEqual([1, 1, 1]);
  expect(result.idsStable).toBe(true);
  expect(result.chapterBookId).toBe(result.bookId);
  expect(result.retrySkipped).toBe(2);
  await deleteDatabase(page, name);
});

test('versioned restore remaps duplicate ids and keeps imported relationships intact', async ({ page }) => {
  const sourceName = await createDatabase(page, 'storyforge-backup-source');
  const targetName = await createDatabase(page, 'storyforge-backup-target');
  const result = await page.evaluate(async ({ sourceName, targetName }) => {
    const { createStorageService, createBackupService } = await import('/src/storage/index.js');
    const source = createStorageService({ databaseName: sourceName });
    await source.repository('series').put({ id: 'series-1', title: 'Series One' });
    await source.repository('books').put({ id: 'book-1', title: 'Book One', seriesId: 'series-1' });
    const canon = { id: 'bible-1', bookId: 'book-1', canon: { tone: 'quiet' } };
    await source.repository('chapters').put({ id: 'chapter-1', title: 'Chapter One', bookId: 'book-1' });
    await source.repository('editions').put({ id: 'edition-1', title: 'English', bookId: 'book-1' });
    await source.repository('storyBible').put(canon);
    await source.repository('storyBibleProposals').put({
      id: 'proposal-1', bookId: 'book-1', sourceChapterId: 'chapter-1',
      targetEntryId: 'bible-1', kind: 'update-entry', title: 'Update canon',
      status: 'pending', baseSnapshot: canon, proposedRecord: { ...canon, canon: { tone: 'dark' } },
      evidence: [{ chapterId: 'chapter-1', quote: 'The sky turned dark.' }],
    });
    await source.repository('storyBibleRevisions').put({
      id: 'revision-1', bookId: 'book-1', targetEntryId: 'bible-1',
      sourceChapterId: 'chapter-1', proposalId: 'proposal-1', action: 'created',
      beforeSnapshot: null, afterSnapshot: canon,
      evidence: [{ chapterId: 'chapter-1', quote: 'The sky turned dark.' }],
    });
    await source.repository('storyBibleRevisions').put({
      id: 'revision-2', bookId: 'book-1', targetEntryId: 'bible-1',
      sourceChapterId: 'chapter-1', proposalId: 'proposal-1', action: 'reverted',
      beforeSnapshot: canon, afterSnapshot: null, revertsRevisionId: 'revision-1',
      evidence: [{ chapterId: 'chapter-1', quote: 'The sky turned dark.' }],
    });
    const backup = await createBackupService(source).exportBackup();

    const target = createStorageService({ databaseName: targetName });
    await target.repository('series').put({ id: 'series-1', title: 'Existing Series' });
    await target.repository('books').put({ id: 'book-1', title: 'Existing Book', seriesId: 'series-1' });
    await target.repository('chapters').put({ id: 'chapter-1', bookId: 'book-1', title: 'Existing Chapter' });
    await target.repository('storyBible').put({ id: 'bible-1', bookId: 'book-1', canon: { tone: 'existing' } });
    await target.repository('storyBibleProposals').put({
      id: 'proposal-1', bookId: 'book-1', sourceChapterId: 'chapter-1',
      targetEntryId: 'bible-1', kind: 'update-entry', title: 'Existing proposal', status: 'pending',
    });
    await target.repository('storyBibleRevisions').put({
      id: 'revision-1', bookId: 'book-1', targetEntryId: 'bible-1', action: 'created',
    });
    await target.repository('storyBibleRevisions').put({
      id: 'revision-2', bookId: 'book-1', targetEntryId: 'bible-1', action: 'reverted',
      revertsRevisionId: 'revision-1',
    });
    const report = await createBackupService(target).importBackup(backup);
    const books = await target.repository('books').getAll();
    const series = await target.repository('series').getAll();
    const chapters = await target.repository('chapters').getAll();
    const editions = await target.repository('editions').getAll();
    const storyBible = await target.repository('storyBible').getAll();
    const proposals = await target.repository('storyBibleProposals').getAll();
    const revisions = await target.repository('storyBibleRevisions').getAll();
    await source.close();
    await target.close();
    const importedBook = books.find(record => record.id !== 'book-1');
    const importedSeries = series.find(record => record.id !== 'series-1');
    const importedChapter = chapters.find(record => record.id !== 'chapter-1');
    const importedBible = storyBible.find(record => record.id !== 'bible-1');
    const importedProposal = proposals.find(record => record.id !== 'proposal-1');
    const importedCreatedRevision = revisions.find(record => record.id !== 'revision-1' && record.action === 'created');
    const importedRevertedRevision = revisions.find(record => record.id !== 'revision-2' && record.action === 'reverted');
    return {
      remapped: report.remapped.length,
      importedCounts: report.imported,
      importedBookSeries: importedBook?.seriesId,
      importedSeriesId: importedSeries?.id,
      chapterBookId: importedChapter?.bookId,
      editionBookId: editions[0]?.bookId,
      bibleBookId: importedBible?.bookId,
      importedChapterId: importedChapter?.id,
      importedBibleId: importedBible?.id,
      proposalSourceChapterId: importedProposal?.sourceChapterId,
      proposalTargetEntryId: importedProposal?.targetEntryId,
      proposalEvidenceChapterId: importedProposal?.evidence?.[0]?.chapterId,
      proposalSnapshotId: importedProposal?.baseSnapshot?.id,
      revisionTargetEntryId: importedRevertedRevision?.targetEntryId,
      revisionSourceChapterId: importedRevertedRevision?.sourceChapterId,
      revisionProposalId: importedRevertedRevision?.proposalId,
      revisionEvidenceChapterId: importedRevertedRevision?.evidence?.[0]?.chapterId,
      revisionBeforeSnapshotId: importedRevertedRevision?.beforeSnapshot?.id,
      revisionRevertsId: importedRevertedRevision?.revertsRevisionId,
      createdRevisionId: importedCreatedRevision?.id,
    };
  }, { sourceName, targetName });
  expect(result.remapped).toBeGreaterThanOrEqual(7);
  expect(result.importedCounts.books).toBe(1);
  expect(result.importedCounts.series).toBe(1);
  expect(result.importedCounts.storyBibleProposals).toBe(1);
  expect(result.importedCounts.storyBibleRevisions).toBe(2);
  expect(result.importedBookSeries).toBe(result.importedSeriesId);
  expect(result.chapterBookId).not.toBe('book-1');
  expect(result.editionBookId).toBe(result.chapterBookId);
  expect(result.bibleBookId).toBe(result.chapterBookId);
  expect(result.proposalSourceChapterId).toBe(result.importedChapterId);
  expect(result.proposalTargetEntryId).toBe(result.importedBibleId);
  expect(result.proposalEvidenceChapterId).toBe(result.importedChapterId);
  expect(result.proposalSnapshotId).toBe(result.importedBibleId);
  expect(result.revisionTargetEntryId).toBe(result.importedBibleId);
  expect(result.revisionSourceChapterId).toBe(result.importedChapterId);
  expect(result.revisionProposalId).not.toBe('proposal-1');
  expect(result.revisionEvidenceChapterId).toBe(result.importedChapterId);
  expect(result.revisionBeforeSnapshotId).toBe(result.importedBibleId);
  expect(result.revisionRevertsId).toBe(result.createdRevisionId);

  await deleteDatabase(page, sourceName);
  await deleteDatabase(page, targetName);
});

test('supports explicit skip and overwrite duplicate-id import policies', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-duplicate-policy-test');
  const result = await page.evaluate(async name => {
    const { createStorageService, createBackupService } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    const backups = createBackupService(storage);
    await storage.repository('books').put({ id: 'collision-book', title: 'Existing copy' });
    const payload = {
      format: 'storyforge-backup',
      version: 1,
      data: { books: [{ id: 'collision-book', title: 'Imported copy' }] },
    };
    const skipped = await backups.importBackup(payload, { duplicateIds: 'skip' });
    const afterSkip = await storage.repository('books').get('collision-book');
    const overwritten = await backups.importBackup(payload, { duplicateIds: 'overwrite' });
    const afterOverwrite = await storage.repository('books').get('collision-book');
    await storage.close();
    return {
      skipped: skipped.skipped.length,
      titleAfterSkip: afterSkip.title,
      overwritten: overwritten.imported.books,
      titleAfterOverwrite: afterOverwrite.title,
    };
  }, name);
  expect(result).toEqual({
    skipped: 1,
    titleAfterSkip: 'Existing copy',
    overwritten: 1,
    titleAfterOverwrite: 'Imported copy',
  });
  await deleteDatabase(page, name);
});

test('rejects invalid backups before changing stored data', async ({ page }) => {
  const name = await createDatabase(page);
  const result = await page.evaluate(async name => {
    const { createStorageService, createBackupService } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    const backup = createBackupService(storage);
    let rejected = false;
    try {
      await backup.importBackup({
        format: 'storyforge-backup', version: 1,
        data: { books: [{ id: 'bad-book' }] },
      });
    } catch { rejected = true; }
    let relationRejected = false;
    try {
      await backup.importBackup({
        format: 'storyforge-backup',
        version: 1,
        data: {
          books: [{ id: 'valid-book', title: 'Valid Book' }],
          chapters: [{ id: 'orphan-chapter', bookId: 'missing-book', title: 'Orphan' }],
        },
      });
    } catch { relationRejected = true; }
    const count = await storage.repository('books').count();
    await storage.close();
    return { rejected, relationRejected, count };
  }, name);
  expect(result).toEqual({ rejected: true, relationRejected: true, count: 0 });
  await deleteDatabase(page, name);
});

test('keeps records intact when the IndexedDB schema version advances', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-upgrade-test');
  const result = await page.evaluate(async name => {
    const { createStorageService, openDatabase } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name, version: 1 });
    await storage.repository('books').put({ id: 'upgrade-book', title: 'Keep me on upgrade' });
    await storage.close();

    const upgraded = await openDatabase({ name, version: 2 });
    const transaction = upgraded.transaction('books', 'readonly');
    const book = await new Promise((resolve, reject) => {
      const request = transaction.objectStore('books').get('upgrade-book');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const version = upgraded.version;
    upgraded.close();
    return { version, title: book?.title };
  }, name);
  expect(result).toEqual({ version: 2, title: 'Keep me on upgrade' });
  await deleteDatabase(page, name);
});

test('Module 01 runtime exposes the shared Module 02 service contracts', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-runtime-storage-test');
  const result = await page.evaluate(async name => {
    const root = document.createElement('div');
    document.body.append(root);
    const { bootstrap } = await import('/src/app/bootstrap.js');
    const runtime = bootstrap(root, {
      migrateLegacyData: false,
      storageOptions: { databaseName: name },
      apiKeyVaultOptions: { databaseName: name + '-secrets' },
    });
    const available = {
      storage: typeof runtime.storage.repository === 'function',
      credentials: typeof runtime.apiKeys.save === 'function',
      migration: typeof runtime.migration.then === 'function',
    };
    await runtime.storage.repository('books').put({ id: 'runtime-book', title: 'Runtime Contract' });
    const saved = await runtime.storage.repository('books').get('runtime-book');
    await runtime.storage.close();
    await runtime.apiKeys.close();
    runtime.destroy();
    await runtime.migration;
    return { ...available, savedTitle: saved?.title };
  }, name);
  expect(result).toEqual({
    storage: true,
    credentials: true,
    migration: true,
    savedTitle: 'Runtime Contract',
  });
  await deleteDatabase(page, name);
});

test('migrates the previous plaintext OpenRouter key into the encrypted vault', async ({ page }) => {
  const vaultName = await createDatabase(page, 'storyforge-key-migration-test');
  const result = await page.evaluate(async vaultName => {
    const legacy = await new Promise((resolve, reject) => {
      const request = indexedDB.open('storyforge-secure-settings', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('secrets');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = legacy.transaction('secrets', 'readwrite');
      transaction.objectStore('secrets').put('legacy-openrouter-secret', 'openrouter_api_key');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    legacy.close();

    const { createApiKeyVault, migrateLegacyApiKey } = await import('/src/storage/index.js');
    const vault = createApiKeyVault({ databaseName: vaultName });
    const report = await migrateLegacyApiKey({ vault });
    const migratedValue = await vault.get('openrouter');

    const oldDb = await new Promise((resolve, reject) => {
      const request = indexedDB.open('storyforge-secure-settings', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const oldValue = await new Promise((resolve, reject) => {
      const transaction = oldDb.transaction('secrets', 'readonly');
      const request = transaction.objectStore('secrets').get('openrouter_api_key');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    oldDb.close();
    await vault.close();
    return { report, migratedValue, oldValue };
  }, vaultName);
  expect(result.report.migrated).toBe(true);
  expect(result.report.removedLegacyCopy).toBe(true);
  expect(result.migratedValue).toBe('legacy-openrouter-secret');
  expect(result.oldValue).toBeUndefined();
  await deleteDatabase(page, vaultName);
  await deleteDatabase(page, 'storyforge-secure-settings');
});

test('concurrent API-key vault instances use one shared encryption key', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-vault-concurrency');
  const result = await page.evaluate(async name => {
    const { createApiKeyVault } = await import('/src/storage/index.js');
    const first = createApiKeyVault({ databaseName: name });
    const second = createApiKeyVault({ databaseName: name });
    await Promise.all([
      first.save('openrouter', 'first-secret-value'),
      second.save('anthropic', 'second-secret-value'),
    ]);
    const [firstValue, secondValue] = await Promise.all([
      first.get('openrouter'),
      second.get('anthropic'),
    ]);
    await first.close();
    await second.close();
    return { firstValue, secondValue };
  }, name);
  expect(result).toEqual({
    firstValue: 'first-secret-value',
    secondValue: 'second-secret-value',
  });
  await deleteDatabase(page, name);
});

test('API keys are encrypted in a separate vault and excluded from story backups', async ({ page }) => {
  const dataName = await createDatabase(page, 'storyforge-data-vault-test');
  const vaultName = await createDatabase(page, 'storyforge-secret-vault-test');
  const result = await page.evaluate(async ({ dataName, vaultName }) => {
    const { createStorageService, createBackupService, createApiKeyVault } = await import('/src/storage/index.js');
    const secret = 'sk-test-never-export-this-value';
    const vault = createApiKeyVault({ databaseName: vaultName });
    await vault.save('openrouter', secret);
    const decrypted = await vault.get('openrouter');
    const providers = await vault.listProviders();

    const rawDb = await new Promise((resolve, reject) => {
      const request = indexedDB.open(vaultName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const read = rawDb.transaction('secrets', 'readonly');
    const saved = await new Promise((resolve, reject) => {
      const request = read.objectStore('secrets').get('openrouter');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    rawDb.close();

    const storage = createStorageService({ databaseName: dataName });
    const backup = await createBackupService(storage).stringifyBackup();
    await storage.close();
    await vault.close();

    const reopenedVault = createApiKeyVault({ databaseName: vaultName });
    const decryptedAfterReopen = await reopenedVault.get('openrouter');
    const keyDb = await new Promise((resolve, reject) => {
      const request = indexedDB.open(vaultName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const keyTransaction = keyDb.transaction('keyring', 'readonly');
    const savedKey = await new Promise((resolve, reject) => {
      const request = keyTransaction.objectStore('keyring').get('primary-aes-gcm');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    keyDb.close();
    await reopenedVault.remove('openrouter');
    const providersAfterRemove = await reopenedVault.listProviders();
    await reopenedVault.close();
    return {
      decrypted,
      decryptedAfterReopen,
      providers,
      providersAfterRemove,
      nonExtractableKey: savedKey.cryptoKey.extractable === false,
      ciphertextContainsPlaintext: JSON.stringify(saved).includes(secret),
      backupContainsPlaintext: backup.includes(secret),
      ciphertextExists: Array.isArray(saved.ciphertext) && saved.ciphertext.length > 0,
    };
  }, { dataName, vaultName });
  expect(result.decrypted).toBe('sk-test-never-export-this-value');
  expect(result.decryptedAfterReopen).toBe('sk-test-never-export-this-value');
  expect(result.providers).toContain('openrouter');
  expect(result.providersAfterRemove).not.toContain('openrouter');
  expect(result.nonExtractableKey).toBe(true);
  expect(result.ciphertextContainsPlaintext).toBe(false);
  expect(result.backupContainsPlaintext).toBe(false);
  expect(result.ciphertextExists).toBe(true);
  await deleteDatabase(page, dataName);
  await deleteDatabase(page, vaultName);
});


test('backup restore remaps default and chapter edition references with their book', async ({ page }) => {
  const sourceName = await createDatabase(page, 'storyforge-edition-backup-source');
  const targetName = await createDatabase(page, 'storyforge-edition-backup-target');
  const result = await page.evaluate(async ({ sourceName, targetName }) => {
    const { createStorageService, createBackupService } = await import('/src/storage/index.js');
    const source = createStorageService({ databaseName: sourceName });
    await source.repository('books').put({
      id: 'edition-book', title: 'Edition Backup', defaultEditionId: 'edition-standard',
    });
    await source.repository('editions').put({
      id: 'edition-standard', bookId: 'edition-book', title: 'Standard Edition',
    });
    await source.repository('editions').put({
      id: 'edition-telugu', bookId: 'edition-book', title: 'Telugu Edition',
    });
    await source.repository('chapters').put({
      id: 'edition-chapter-1', bookId: 'edition-book', editionId: 'edition-standard',
      title: 'Original chapter', text: 'Original manuscript text.',
    });
    await source.repository('chapters').put({
      id: 'edition-chapter-2', bookId: 'edition-book', editionId: 'edition-telugu',
      title: 'Translated chapter', text: 'Translated manuscript text.',
    });
    await source.repository('storyBible').put({
      id: 'edition-bible', bookId: 'edition-book', title: 'Shared canon',
    });
    const payload = await createBackupService(source).exportBackup();

    const target = createStorageService({ databaseName: targetName });
    await target.repository('books').put({ id: 'edition-book', title: 'Existing book' });
    await target.repository('editions').put({
      id: 'edition-standard', bookId: 'edition-book', title: 'Existing edition',
    });
    const report = await createBackupService(target).importBackup(payload);
    const books = await target.repository('books').getAll();
    const editions = await target.repository('editions').getAll();
    const chapters = await target.repository('chapters').getAll();
    const bible = await target.repository('storyBible').getAll();
    const importedBook = books.find(record => record.id !== 'edition-book');
    const importedEditions = editions.filter(record => record.bookId === importedBook.id);
    const importedChapters = chapters.filter(record => record.bookId === importedBook.id);
    const standard = importedEditions.find(record => record.title === 'Standard Edition');
    await source.close();
    await target.close();
    return {
      importedBookId: importedBook.id,
      defaultEditionId: importedBook.defaultEditionId,
      standardEditionId: standard.id,
      chapterEditionIds: importedChapters.map(record => record.editionId).sort(),
      expectedEditionIds: importedEditions.map(record => record.id).sort(),
      allChapterBookIdsMatch: importedChapters.every(record => record.bookId === importedBook.id),
      bibleHasNoEdition: !Object.hasOwn(bible.find(record => record.bookId === importedBook.id), 'editionId'),
      remapped: report.remapped.map(item => item.store),
    };
  }, { sourceName, targetName });
  expect(result.defaultEditionId).toBe(result.standardEditionId);
  expect(result.chapterEditionIds).toEqual(result.expectedEditionIds);
  expect(result.allChapterBookIdsMatch).toBe(true);
  expect(result.bibleHasNoEdition).toBe(true);
  expect(result.remapped).toContain('books');
  expect(result.remapped).toContain('editions');
  await deleteDatabase(page, sourceName);
  await deleteDatabase(page, targetName);
});

test('rejects chapter edition references owned by another book before writing the backup', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-edition-reference-validation');
  const result = await page.evaluate(async name => {
    const { createStorageService, createBackupService } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    let rejected = false;
    try {
      await createBackupService(storage).importBackup({
        format: 'storyforge-backup',
        version: 1,
        data: {
          books: [{ id: 'valid-book', title: 'Valid Book' }, { id: 'other-book', title: 'Other Book' }],
          editions: [{ id: 'other-edition', bookId: 'other-book', title: 'Other edition' }],
          chapters: [{ id: 'bad-chapter', bookId: 'valid-book', editionId: 'other-edition', title: 'Wrong edition' }],
        },
      });
    } catch { rejected = true; }
    const counts = {
      books: await storage.repository('books').count(),
      editions: await storage.repository('editions').count(),
      chapters: await storage.repository('chapters').count(),
    };
    await storage.close();
    return { rejected, counts };
  }, name);
  expect(result).toEqual({ rejected: true, counts: { books: 0, editions: 0, chapters: 0 } });
  await deleteDatabase(page, name);
});

test('backup restore remaps Story Bible relationship IDs when duplicate entries are imported', async ({ page }) => {
  const sourceName = await createDatabase(page, 'storyforge-bible-backup-source');
  const targetName = await createDatabase(page, 'storyforge-bible-backup-target');
  const result = await page.evaluate(async ({ sourceName, targetName }) => {
    const { createStorageService, createBackupService } = await import('/src/storage/index.js');
    const source = createStorageService({ databaseName: sourceName });
    await source.repository('books').put({ id: 'bible-book', title: 'Source Story' });
    await source.repository('storyBible').put({
      id: 'bible-hero', bookId: 'bible-book', section: 'characters', title: 'Mira Khan',
    });
    await source.repository('storyBible').put({
      id: 'bible-city', bookId: 'bible-book', section: 'locations', title: 'Aster City',
      relationships: [{ targetId: 'bible-hero', type: 'home of' }],
    });
    const payload = await createBackupService(source).exportBackup();

    const target = createStorageService({ databaseName: targetName });
    await target.repository('books').put({ id: 'bible-book', title: 'Existing Story' });
    await target.repository('storyBible').put({
      id: 'bible-hero', bookId: 'bible-book', section: 'characters', title: 'Existing Hero',
    });
    const report = await createBackupService(target).importBackup(payload);
    const importedBook = (await target.repository('books').getAll()).find(record => record.title === 'Source Story');
    const importedEntries = (await target.repository('storyBible').getAll()).filter(record => record.bookId === importedBook.id);
    const importedHero = importedEntries.find(record => record.title === 'Mira Khan');
    const importedCity = importedEntries.find(record => record.title === 'Aster City');
    const data = {
      importedBookId: importedBook.id,
      importedHeroId: importedHero.id,
      cityBookId: importedCity.bookId,
      cityTargetId: importedCity.relationships[0].targetId,
      remappedStores: report.remapped.map(item => item.store),
    };
    await source.close();
    await target.close();
    return data;
  }, { sourceName, targetName });

  expect(result.importedBookId).not.toBe('bible-book');
  expect(result.importedHeroId).not.toBe('bible-hero');
  expect(result.cityBookId).toBe(result.importedBookId);
  expect(result.cityTargetId).toBe(result.importedHeroId);
  expect(result.remappedStores).toContain('storyBible');
  await deleteDatabase(page, sourceName);
  await deleteDatabase(page, targetName);
});

test('backup restore rejects Story Bible relationships that cross book boundaries without partial writes', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-bible-cross-book-reference');
  const result = await page.evaluate(async name => {
    const { createStorageService, createBackupService } = await import('/src/storage/index.js');
    const storage = createStorageService({ databaseName: name });
    let rejected = false;
    try {
      await createBackupService(storage).importBackup({
        format: 'storyforge-backup',
        version: 1,
        data: {
          books: [{ id: 'bible-left-book', title: 'Left Book' }, { id: 'bible-right-book', title: 'Right Book' }],
          storyBible: [
            {
              id: 'bible-left-entry', bookId: 'bible-left-book', title: 'Left Entry',
              relationships: [{ targetId: 'bible-right-entry', type: 'crosses into' }],
            },
            { id: 'bible-right-entry', bookId: 'bible-right-book', title: 'Right Entry' },
          ],
        },
      });
    } catch { rejected = true; }
    const counts = {
      books: await storage.repository('books').count(),
      storyBible: await storage.repository('storyBible').count(),
    };
    await storage.close();
    return { rejected, counts };
  }, name);
  expect(result).toEqual({ rejected: true, counts: { books: 0, storyBible: 0 } });
  await deleteDatabase(page, name);
});

test('assigns legacy chapters without an edition to Standard Edition without changing manuscript fields', async ({ page }) => {
  const name = await createDatabase(page, 'storyforge-standard-edition-migration');
  const result = await page.evaluate(async name => {
    const { createStorageService } = await import('/src/storage/index.js');
    const { createLibraryModule } = await import('/src/modules/library/library-module.js');
    const { createEditionManagementModule } = await import('/src/modules/edition-management/edition-management-module.js');
    const storage = createStorageService({ databaseName: name });
    await storage.repository('books').put({
      id: 'legacy-edition-book', title: 'Legacy Edition Book',
      author: 'Original Author', synopsis: 'Keep this book metadata.',
    });
    await storage.repository('chapters').put({
      id: 'legacy-edition-chapter',
      bookId: 'legacy-edition-book',
      title: 'Legacy chapter',
      text: '<p>Keep the original manuscript intact.</p>',
      wordCount: 7,
      formatting: { alignment: 'center', emphasis: true },
    });

    const library = createLibraryModule({ storage, migration: Promise.resolve() });
    await library.initialize();
    const editions = createEditionManagementModule({ storage, library, migration: Promise.resolve() });
    await editions.initialize();

    const book = await storage.repository('books').get('legacy-edition-book');
    const chapter = await storage.repository('chapters').get('legacy-edition-chapter');
    const allEditions = await storage.repository('editions').getAll();
    const standard = allEditions.find(record => record.bookId === book.id && record.title === 'Standard Edition');
    const result = {
      defaultEditionId: book.defaultEditionId,
      standardEditionId: standard?.id,
      chapterEditionId: chapter.editionId,
      chapterText: chapter.text,
      wordCount: chapter.wordCount,
      formatting: chapter.formatting,
      chapterId: chapter.id,
      bookId: chapter.bookId,
    };
    editions.destroy();
    await storage.close();
    return result;
  }, name);
  expect(result.standardEditionId).toBeTruthy();
  expect(result.defaultEditionId).toBe(result.standardEditionId);
  expect(result.chapterEditionId).toBe(result.standardEditionId);
  expect(result.chapterId).toBe('legacy-edition-chapter');
  expect(result.bookId).toBe('legacy-edition-book');
  expect(result.chapterText).toBe('<p>Keep the original manuscript intact.</p>');
  expect(result.wordCount).toBe(7);
  expect(result.formatting).toEqual({ alignment: 'center', emphasis: true });
  await deleteDatabase(page, name);
});

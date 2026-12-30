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
  expect(result.version).toBe(1);
  expect(result.stores).toEqual(expect.arrayContaining(['books', 'series', 'chapters', 'editions', 'storyBible', 'recovery', 'metadata']));
  expect(result.rejected).toBe(true);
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

test('versioned restore remaps duplicate ids and keeps imported relationships intact', async ({ page }) => {
  const sourceName = await createDatabase(page, 'storyforge-backup-source');
  const targetName = await createDatabase(page, 'storyforge-backup-target');
  const result = await page.evaluate(async ({ sourceName, targetName }) => {
    const { createStorageService, createBackupService } = await import('/src/storage/index.js');
    const source = createStorageService({ databaseName: sourceName });
    await source.repository('series').put({ id: 'series-1', title: 'Series One' });
    await source.repository('books').put({ id: 'book-1', title: 'Book One', seriesId: 'series-1' });
    await source.repository('chapters').put({ id: 'chapter-1', title: 'Chapter One', bookId: 'book-1' });
    await source.repository('editions').put({ id: 'edition-1', title: 'English', bookId: 'book-1' });
    await source.repository('storyBible').put({ id: 'bible-1', bookId: 'book-1', canon: { tone: 'quiet' } });
    const backup = await createBackupService(source).exportBackup();

    const target = createStorageService({ databaseName: targetName });
    await target.repository('series').put({ id: 'series-1', title: 'Existing Series' });
    await target.repository('books').put({ id: 'book-1', title: 'Existing Book', seriesId: 'series-1' });
    const report = await createBackupService(target).importBackup(backup);
    const books = await target.repository('books').getAll();
    const series = await target.repository('series').getAll();
    const chapters = await target.repository('chapters').getAll();
    const editions = await target.repository('editions').getAll();
    const storyBible = await target.repository('storyBible').getAll();
    await source.close();
    await target.close();
    const importedBook = books.find(record => record.id !== 'book-1');
    const importedSeries = series.find(record => record.id !== 'series-1');
    return {
      remapped: report.remapped.length,
      importedCounts: report.imported,
      importedBookSeries: importedBook?.seriesId,
      importedSeriesId: importedSeries?.id,
      chapterBookId: chapters[0]?.bookId,
      editionBookId: editions[0]?.bookId,
      bibleBookId: storyBible[0]?.bookId,
    };
  }, { sourceName, targetName });
  expect(result.remapped).toBe(2);
  expect(result.importedCounts.books).toBe(1);
  expect(result.importedCounts.series).toBe(1);
  expect(result.importedBookSeries).toBe(result.importedSeriesId);
  expect(result.chapterBookId).not.toBe('book-1');
  expect(result.editionBookId).toBe(result.chapterBookId);
  expect(result.bibleBookId).toBe(result.chapterBookId);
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

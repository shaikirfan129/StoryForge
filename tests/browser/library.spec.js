import { test, expect } from '@playwright/test';

async function openLibrary(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Library' }).click();
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
}

async function createBook(page, {
  title = 'The Glass Horizon',
  author = 'A. Writer',
  description = 'A story about the long road home.',
  genres = 'Fantasy, Adventure',
  status = 'in-progress',
} = {}) {
  await page.getByRole('button', { name: /New book/ }).click();
  const form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill(title);
  await form.locator('[name="author"]').fill(author);
  await form.locator('[name="description"]').fill(description);
  await form.locator('[name="genres"]').fill(genres);
  await form.locator('[name="status"]').selectOption(status);
  await form.getByRole('button', { name: 'Create book' }).click();
  await expect(page.getByRole('button', { name: new RegExp('Open ' + title) })).toBeVisible();
}

async function storageSnapshot(page) {
  return page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const [books, chapters, editions, bibles, series] = await Promise.all([
      storage.repository('books').getAll(),
      storage.repository('chapters').getAll(),
      storage.repository('editions').getAll(),
      storage.repository('storyBible').getAll(),
      storage.repository('series').getAll(),
    ]);
    await storage.close();
    return { books, chapters, editions, bibles, series };
  });
}

test.beforeEach(async ({ page }) => {
  await openLibrary(page);
});

test('creates books and series, links them, and opens book-level module navigation', async ({ page }) => {
  await page.getByRole('button', { name: /New series/ }).click();
  const seriesForm = page.locator('form[data-module-form="library-series"]');
  await seriesForm.locator('[name="title"]').fill('The Rainford Cycle');
  await seriesForm.locator('[name="description"]').fill('Stories set around Rainford City.');
  await seriesForm.getByRole('button', { name: 'Create series' }).click();
  await expect(page.locator('.library-series-row').filter({ hasText: 'The Rainford Cycle' })).toBeVisible();

  await page.getByRole('button', { name: /New book/ }).click();
  const bookForm = page.locator('form[data-module-form="library-book"]');
  await bookForm.locator('[name="title"]').fill('Midnight Circuit');
  await bookForm.locator('[name="author"]').fill('I. Khan');
  await bookForm.locator('[name="description"]').fill('A driver finds a second life after midnight.');
  await bookForm.locator('[name="genres"]').fill('Action, Urban Fantasy');
  await bookForm.locator('[name="status"]').selectOption('planned');
  await bookForm.locator('[name="seriesId"]').selectOption({ label: 'The Rainford Cycle' });
  await bookForm.getByRole('button', { name: 'Create book' }).click();

  const card = page.getByRole('article').filter({ has: page.getByRole('button', { name: 'Open Midnight Circuit' }) });
  await expect(card).toBeVisible();
  await expect(card.getByText('The Rainford Cycle')).toBeVisible();
  await expect(card.getByText('Action')).toBeVisible();

  await card.getByRole('button', { name: 'Open Midnight Circuit' }).click();
  await expect(page.locator('.page-heading h1', { hasText: 'Midnight Circuit' })).toBeVisible();
  await expect(page.getByText('A driver finds a second life after midnight.')).toBeVisible();
  await page.getByRole('button', { name: 'Chapters' }).click();
  await expect(page.getByRole('heading', { name: 'Midnight Circuit · Chapters' })).toBeVisible();
  await expect(page).toHaveURL(/#chapters$/);
});

test('uploads a local cover image, previews it, optimises it and persists it after reload', async ({ page }) => {
  await page.getByRole('button', { name: /New book/ }).click();
  const form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill('The Uploaded Cover');
  await form.locator('[name="author"]').fill('I. Khan');
  await form.locator('[name="coverFile"]').setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGO4o2H0HwAFUAI2mvWMawAAAABJRU5ErkJggg==', 'base64'),
  });

  const preview = form.locator('[data-cover-preview]');
  await expect(preview).toBeVisible();
  await expect(preview.locator('img')).toBeVisible();
  await expect(preview).toContainText('cover.png');

  await form.getByRole('button', { name: 'Create book' }).click();
  const card = page.locator('.library-book-card').filter({ has: page.getByRole('button', { name: 'Open The Uploaded Cover' }) });
  await expect(card.locator('.library-book-card__cover img')).toBeVisible();

  await card.getByRole('button', { name: 'Edit' }).click();
  const editForm = page.locator('form[data-module-form="library-book"]');
  await expect(editForm.locator('[data-cover-preview]')).toBeVisible();
  await editForm.locator('[name="description"]').fill('Description changed without replacing the cover.');
  await editForm.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/Book details saved/)).toBeVisible();

  let snapshot = await storageSnapshot(page);
  let savedBook = snapshot.books.find(book => book.title === 'The Uploaded Cover');
  expect(savedBook.cover.startsWith('data:image/jpeg;base64,')).toBe(true);
  expect(savedBook.cover.length).toBeLessThan(2_000_000);

  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Library' }).click();
  const reloadedCard = page.locator('.library-book-card').filter({ has: page.getByRole('button', { name: 'Open The Uploaded Cover' }) });
  await expect(reloadedCard.locator('.library-book-card__cover img')).toBeVisible();
  snapshot = await storageSnapshot(page);
  savedBook = snapshot.books.find(book => book.title === 'The Uploaded Cover');
  expect(savedBook.cover.startsWith('data:image/jpeg;base64,')).toBe(true);
});

test('edits series metadata without changing its linked books', async ({ page }) => {
  await page.getByRole('button', { name: /New series/ }).click();
  let form = page.locator('form[data-module-form="library-series"]');
  await form.locator('[name="title"]').fill('First Draft Series');
  await form.locator('[name="description"]').fill('Original series description.');
  await form.getByRole('button', { name: 'Create series' }).click();

  await page.getByRole('button', { name: /New book/ }).click();
  const bookForm = page.locator('form[data-module-form="library-book"]');
  await bookForm.locator('[name="title"]').fill('Series Member');
  await bookForm.locator('[name="seriesId"]').selectOption({ label: 'First Draft Series' });
  await bookForm.getByRole('button', { name: 'Create book' }).click();

  const before = await storageSnapshot(page);
  const bookId = before.books.find(book => book.title === 'Series Member')?.id;
  const seriesId = before.series.find(item => item.title === 'First Draft Series')?.id;
  expect(before.books.find(book => book.id === bookId)?.seriesId).toBe(seriesId);

  const seriesRow = page.locator('.library-series-row').filter({ hasText: 'First Draft Series' });
  await seriesRow.getByRole('button', { name: 'Edit' }).click();
  form = page.locator('form[data-module-form="library-series"]');
  await form.locator('[name="title"]').fill('Revised Series Name');
  await form.locator('[name="description"]').fill('Updated collection description.');
  await form.getByRole('button', { name: 'Save series' }).click();

  const after = await storageSnapshot(page);
  expect(after.series.find(item => item.id === seriesId)).toMatchObject({
    title: 'Revised Series Name',
    description: 'Updated collection description.',
  });
  expect(after.books.find(book => book.id === bookId)?.seriesId).toBe(seriesId);
});

test('search, status/genre/series filters and sorting operate on the saved collection', async ({ page }) => {
  await page.getByRole('button', { name: /New series/ }).click();
  const seriesForm = page.locator('form[data-module-form="library-series"]');
  await seriesForm.locator('[name="title"]').fill('Northbound');
  await seriesForm.getByRole('button', { name: 'Create series' }).click();

  await page.getByRole('button', { name: /New book/ }).click();
  let form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill('Amber Station');
  await form.locator('[name="author"]').fill('Leena');
  await form.locator('[name="genres"]').fill('Mystery');
  await form.locator('[name="status"]').selectOption('completed');
  await form.locator('[name="seriesId"]').selectOption({ label: 'Northbound' });
  await form.getByRole('button', { name: 'Create book' }).click();

  await page.getByRole('button', { name: /New book/ }).click();
  form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill('Blue Orchard');
  await form.locator('[name="author"]').fill('Mira');
  await form.locator('[name="genres"]').fill('Romance');
  await form.locator('[name="status"]').selectOption('idea');
  await form.getByRole('button', { name: 'Create book' }).click();

  const filters = page.locator('form[data-module-form="library-filters"]');
  await filters.locator('[name="query"]').fill('Amber');
  await filters.locator('[name="status"]').selectOption('completed');
  await filters.locator('[name="genre"]').selectOption('Mystery');
  await filters.locator('[name="series"]').selectOption({ label: 'Northbound' });
  await filters.locator('[name="sort"]').selectOption('title');
  await filters.getByRole('button', { name: 'Apply filters' }).click();

  await expect(page.getByRole('button', { name: 'Open Amber Station' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Blue Orchard' })).toHaveCount(0);

  const updatedFilters = page.locator('form[data-module-form="library-filters"]');
  await updatedFilters.locator('[name="query"]').fill('does-not-exist');
  await updatedFilters.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('heading', { name: 'No books match these filters.' })).toBeVisible();
});

test('editing book metadata preserves unknown metadata, manuscript chapters, editions and Story Bible', async ({ page }) => {
  await createBook(page, { title: 'The Quiet Engine' });
  const seeded = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const books = storage.repository('books');
    const book = (await books.getAll()).find(record => record.title === 'The Quiet Engine');
    await books.put({
      ...book,
      protectedProjectMetadata: { canonLock: true, originalSource: 'author-import' },
    });
    await storage.repository('chapters').put({
      id: 'quiet-chapter-1', bookId: book.id, title: 'Chapter One', text: '<p>Original manuscript body.</p>',
      wordCount: 4,
    });
    await storage.repository('editions').put({
      id: 'quiet-edition-1', bookId: book.id, title: 'English Edition', language: 'en',
    });
    await storage.repository('storyBible').put({
      id: 'quiet-bible-1', bookId: book.id, sections: { protagonist: 'A careful mechanic.' },
    });
    await storage.close();
    return book.id;
  });

  await page.getByRole('button', { name: 'Edit' }).click();
  const form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill('The Quiet Engine — Revised');
  await form.locator('[name="description"]').fill('The revised synopsis.');
  await form.locator('[name="genres"]').fill('Literary, Mystery');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('button', { name: 'Open The Quiet Engine — Revised' })).toBeVisible();

  const snapshot = await storageSnapshot(page);
  const book = snapshot.books.find(record => record.id === seeded);
  expect(book.title).toBe('The Quiet Engine — Revised');
  expect(book.description).toBe('The revised synopsis.');
  expect(book.protectedProjectMetadata).toEqual({ canonLock: true, originalSource: 'author-import' });
  expect(snapshot.chapters).toContainEqual(expect.objectContaining({
    id: 'quiet-chapter-1',
    bookId: seeded,
    text: '<p>Original manuscript body.</p>',
    wordCount: 4,
  }));
  expect(snapshot.editions).toContainEqual(expect.objectContaining({
    id: 'quiet-edition-1',
    bookId: seeded,
    language: 'en',
  }));
  expect(snapshot.bibles).toContainEqual(expect.objectContaining({
    id: 'quiet-bible-1',
    bookId: seeded,
    sections: { protagonist: 'A careful mechanic.' },
  }));
});

test('moving a book to Trash and restoring it never deletes its associated writing data', async ({ page }) => {
  await createBook(page, { title: 'Saved Manuscript' });
  const bookId = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const book = (await storage.repository('books').getAll()).find(record => record.title === 'Saved Manuscript');
    await storage.repository('chapters').put({ id: 'saved-chapter', bookId: book.id, title: 'Saved chapter', text: 'Keep me.' });
    await storage.repository('editions').put({ id: 'saved-edition', bookId: book.id, title: 'Original edition' });
    await storage.repository('storyBible').put({ id: 'saved-bible', bookId: book.id, sections: { world: 'Do not remove.' } });
    await storage.close();
    return book.id;
  });

  const card = page.getByRole('article').filter({ has: page.getByRole('button', { name: 'Open Saved Manuscript' }) });
  await card.getByRole('button', { name: 'Move to Trash' }).click();
  await expect(page.getByRole('button', { name: 'Open Saved Manuscript' })).toHaveCount(0);
  await expect(page.getByText(/Chapters, editions and Story Bible records were preserved/)).toBeVisible();

  await page.getByRole('button', { name: /Trash/ }).click();
  await expect(page.getByRole('button', { name: 'Open Saved Manuscript' })).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('button', { name: 'Open Saved Manuscript' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to Library' }).click();
  await expect(page.getByRole('button', { name: 'Open Saved Manuscript' })).toBeVisible();

  const snapshot = await storageSnapshot(page);
  expect(snapshot.books.find(book => book.id === bookId)?.deletedAt).toBeUndefined();
  expect(snapshot.chapters).toContainEqual(expect.objectContaining({ id: 'saved-chapter', bookId, text: 'Keep me.' }));
  expect(snapshot.editions).toContainEqual(expect.objectContaining({ id: 'saved-edition', bookId }));
  expect(snapshot.bibles).toContainEqual(expect.objectContaining({ id: 'saved-bible', bookId }));
});

test('deleting a series keeps its books and turns them into standalone books', async ({ page }) => {
  await page.getByRole('button', { name: /New series/ }).click();
  const seriesForm = page.locator('form[data-module-form="library-series"]');
  await seriesForm.locator('[name="title"]').fill('Delete Me Series');
  await seriesForm.getByRole('button', { name: 'Create series' }).click();

  await page.getByRole('button', { name: /New book/ }).click();
  const bookForm = page.locator('form[data-module-form="library-book"]');
  await bookForm.locator('[name="title"]').fill('Book Stays');
  await bookForm.locator('[name="seriesId"]').selectOption({ label: 'Delete Me Series' });
  await bookForm.getByRole('button', { name: 'Create book' }).click();
  const bookId = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const book = (await storage.repository('books').getAll()).find(record => record.title === 'Book Stays');
    await storage.repository('chapters').put({ id: 'series-child-chapter', bookId: book.id, title: 'Kept chapter', text: 'Still here.' });
    await storage.close();
    return book.id;
  });

  const seriesRow = page.locator('.library-series-row').filter({ hasText: 'Delete Me Series' });
  await seriesRow.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(/standalone books/)).toBeVisible();
  await expect(page.getByText('Delete Me Series')).toHaveCount(0);

  const snapshot = await storageSnapshot(page);
  const book = snapshot.books.find(record => record.id === bookId);
  expect(book).toBeTruthy();
  expect(book.seriesId).toBeUndefined();
  expect(snapshot.chapters).toContainEqual(expect.objectContaining({
    id: 'series-child-chapter',
    bookId,
    text: 'Still here.',
  }));
});

test('the library and book details survive a page reload', async ({ page }) => {
  await createBook(page, { title: 'Reload Keeps My Book' });
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Library' }).click();
  await expect(page.getByRole('button', { name: 'Open Reload Keeps My Book' })).toBeVisible();
  await page.getByRole('button', { name: 'Open Reload Keeps My Book' }).click();
  await expect(page.locator('.page-heading h1', { hasText: 'Reload Keeps My Book' })).toBeVisible();
});

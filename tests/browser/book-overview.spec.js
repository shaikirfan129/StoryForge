import { test, expect } from '@playwright/test';

async function openLibrary(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#library');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
}

async function createBook(page, title = 'The Midnight Archive') {
  await page.getByRole('button', { name: /New book/ }).click();
  const form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill(title);
  await form.locator('[name="author"]').fill('I. Khan');
  await form.locator('[name="description"]').fill('A historian discovers a city hidden between forgotten pages.');
  await form.locator('[name="genres"]').fill('Mystery, Fantasy');
  await form.locator('[name="status"]').selectOption('in-progress');
  await form.getByRole('button', { name: 'Create book' }).click();
  await expect(page.getByRole('button', { name: new RegExp('Open ' + title) })).toBeVisible();
}

async function seedBookRecords(page, title = 'The Midnight Archive') {
  return page.evaluate(async title => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const book = (await storage.repository('books').getAll()).find(record => record.title === title);
    const now = Date.now();
    const activeEditionId = await storage.getMetadata('editions.active:' + book.id);
    await storage.repository('chapters').put({
      id: 'overview-chapter-1',
      bookId: book.id,
      ...(activeEditionId ? { editionId: activeEditionId } : {}),
      title: 'The First Clue',
      text: '<p>The archive opened at midnight.</p><p>Nothing inside was older than tomorrow.</p>',
      updatedAt: new Date(now - 120000).toISOString(),
    });
    await storage.repository('chapters').put({
      id: 'overview-chapter-2',
      bookId: book.id,
      ...(activeEditionId ? { editionId: activeEditionId } : {}),
      title: 'A Map of Silence',
      wordCount: 120,
      text: 'The manuscript body has been saved for this chapter.',
      updatedAt: new Date(now - 60000).toISOString(),
    });
    await storage.repository('chapters').put({
      id: 'overview-chapter-3',
      bookId: book.id,
      ...(activeEditionId ? { editionId: activeEditionId } : {}),
      title: 'Unwritten Room',
    });
    await storage.repository('editions').put({
      id: 'overview-edition-1',
      bookId: book.id,
      title: 'English edition',
      language: 'en',
      updatedAt: new Date(now - 30000).toISOString(),
    });
    await storage.repository('editions').put({
      id: 'overview-edition-2',
      bookId: book.id,
      title: 'Telugu edition',
      language: 'te',
    });
    await storage.repository('chapters').put({
      id: 'inactive-edition-chapter',
      bookId: book.id,
      editionId: 'overview-edition-2',
      title: 'Inactive edition chapter must stay separate',
      wordCount: 999,
      text: 'Do not include this text in the active manuscript total.',
    });
    await storage.repository('storyBible').put({
      id: 'overview-bible-1',
      bookId: book.id,
      sections: { characters: ['Mira'], places: ['The Archive'] },
      updatedAt: new Date(now - 10000).toISOString(),
    });
    await storage.repository('chapters').put({
      id: 'unrelated-book-chapter',
      bookId: 'another-book',
      editionId: 'another-edition',
      title: 'Must not appear',
      wordCount: 999,
    });
    await storage.close();
    return book.id;
  }, title);
}

test('opens the real book overview with isolated chapter, edition, Story Bible and progress data', async ({ page }) => {
  await openLibrary(page);
  await createBook(page);
  await page.getByRole('button', { name: 'Open The Midnight Archive' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('The Midnight Archive');
  await seedBookRecords(page);
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');

  await expect(page.locator('.page-heading h1')).toHaveText('The Midnight Archive');
  await expect(page.getByText('by I. Khan')).toBeVisible();
  await expect(page.getByText('A historian discovers a city hidden between forgotten pages.')).toBeVisible();

  await expect(page.getByRole('progressbar', { name: 'Chapters with manuscript text' })).toHaveAttribute('aria-valuenow', '67');
  await expect(page.getByText('2 of 3 chapters have text')).toBeVisible();
  await expect(page.getByText('20 words written')).toBeVisible();
  const chapterPanel = page.locator('.book-overview-panel').filter({
    has: page.getByRole('heading', { name: 'Chapter overview' }),
  });
  await expect(chapterPanel.getByText('The First Clue')).toBeVisible();
  await expect(chapterPanel.getByText('A Map of Silence')).toBeVisible();
  await expect(chapterPanel.getByText('Unwritten Room')).toBeVisible();
  const editionPanel = page.locator('.book-overview-panel').filter({
    has: page.getByRole('heading', { name: 'Edition overview' }),
  });
  await expect(editionPanel.getByText('English edition')).toBeVisible();
  await expect(editionPanel.getByText('Telugu edition')).toBeVisible();
  await expect(page.getByText('1 Story Bible record(s) · 2 section(s)')).toBeVisible();
  await expect(page.getByText('Chapter · The First Clue')).toBeVisible();
  await expect(page.getByText('Must not appear')).toHaveCount(0);
  await expect(chapterPanel.getByText('Inactive edition chapter must stay separate')).toHaveCount(0);
  await expect(page.locator('#app')).toHaveAttribute('data-current-route', 'book-overview');
});

test('opens the existing book editor from the selected book overview', async ({ page }) => {
  await openLibrary(page);
  await createBook(page, 'Editable Overview Book');
  await page.getByRole('button', { name: 'Open Editable Overview Book' }).click();

  await expect(page.locator('.page-heading h1')).toHaveText('Editable Overview Book');
  await page.getByRole('button', { name: 'Edit book information' }).click();

  await expect(page.locator('#app')).toHaveAttribute('data-current-route', 'library');
  const form = page.locator('form[data-module-form="library-book"]');
  await expect(form).toBeVisible();
  await expect(form.locator('[name="title"]')).toHaveValue('Editable Overview Book');
  await expect(form.locator('[name="author"]')).toHaveValue('I. Khan');

  await form.locator('[name="title"]').fill('Updated Overview Book');
  await form.locator('[name="description"]').fill('Edited from the book overview screen.');
  await form.getByRole('button', { name: 'Save changes' }).click();

  await expect(page.getByRole('button', { name: 'Open Updated Overview Book' })).toBeVisible();
  await expect(page.getByText('Edited from the book overview screen.')).toBeVisible();
});

test('offers a real book picker when opened without a selected book', async ({ page }) => {
  await openLibrary(page);
  await createBook(page, 'Choose Me');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: /Your book workspace/ }).click();

  await expect(page.getByRole('heading', { name: 'Choose a book.' })).toBeVisible();
  await page.getByRole('button', { name: /Choose Me/ }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Choose Me');
  await expect(page.getByText('A central place for this story.')).toHaveCount(0);
});

test('book-specific links open the correct writing and planning destinations', async ({ page }) => {
  await openLibrary(page);
  await createBook(page, 'Route Test Book');
  await page.getByRole('button', { name: 'Open Route Test Book' }).click();

  await page.getByRole('button', { name: 'Chapters' }).click();
  await expect(page.getByRole('heading', { name: 'Route Test Book · Chapters' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Route Test Book');

  await page.getByRole('button', { name: 'Editions' }).click();
  await expect(page.getByRole('heading', { name: 'Route Test Book · Editions' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();

  await page.getByRole('button', { name: 'Story Bible' }).click();
  await expect(page.getByRole('heading', { name: 'Route Test Book · Story Bible' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();

  await page.getByRole('button', { name: 'Notes' }).click();
  await expect(page.getByRole('heading', { name: 'Notes.' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();

  await page.getByRole('button', { name: 'Book planner' }).click();
  await expect(page.getByRole('heading', { name: 'Book planner.' })).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
});

test('refreshes manuscript statistics after returning from another book module', async ({ page }) => {
  await openLibrary(page);
  await createBook(page, 'Refreshable Book');
  await page.getByRole('button', { name: 'Open Refreshable Book' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Refreshable Book');
  await seedBookRecords(page, 'Refreshable Book');
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByText('20 words written')).toBeVisible();

  await page.getByRole('button', { name: 'Chapters' }).click();
  await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapter = await storage.repository('chapters').get('overview-chapter-1');
    const updatedText = Array.from({ length: 80 }, (_, index) => 'manuscript' + index).join(' ');
    await storage.repository('chapters').put({
      ...chapter,
      content: updatedText,
      wordCount: 1,
      updatedAt: new Date().toISOString(),
    });
    await storage.close();
  });

  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Refreshable Book');
  await expect(page.getByText('89 words written')).toBeVisible();
});

test('remembers the selected book and restores its overview after reload', async ({ page }) => {
  await openLibrary(page);
  await createBook(page, 'Remembered Book');
  const bookId = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const book = (await storage.repository('books').getAll()).find(record => record.title === 'Remembered Book');
    await storage.close();
    return book.id;
  });
  await page.getByRole('button', { name: 'Open Remembered Book' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Remembered Book');
  await expect.poll(async () => page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const selected = await storage.getMetadata('library.activeBookId');
    await storage.close();
    return selected;
  })).toBe(bookId);

  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.locator('#app')).toHaveAttribute('data-current-route', 'book-overview');
  await expect(page.locator('.page-heading h1')).toHaveText('Remembered Book');
});

test('shows a useful empty overview and zero progress when the selected book has no chapters', async ({ page }) => {
  await openLibrary(page);
  await createBook(page, 'Empty Manuscript');
  await page.getByRole('button', { name: 'Open Empty Manuscript' }).click();

  await expect(page.locator('.page-heading h1')).toHaveText('Empty Manuscript');
  await expect(page.getByRole('progressbar', { name: 'Chapters with manuscript text' })).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByText('0 of 0 chapters have text')).toBeVisible();
  await expect(page.getByText('No chapters saved yet.')).toBeVisible();
  await expect(page.getByText('Standard Edition').first()).toBeVisible();
});

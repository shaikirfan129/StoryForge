import { test, expect } from '@playwright/test';

async function openBookEditions(page, title = 'Edition Test Book') {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#library');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await page.getByRole('button', { name: /New book/ }).click();
  const bookForm = page.locator('form[data-module-form="library-book"]');
  await bookForm.locator('[name="title"]').fill(title);
  await bookForm.locator('[name="author"]').fill('Edition Author');
  await bookForm.getByRole('button', { name: 'Create book' }).click();
  await page.getByRole('button', { name: 'Open ' + title }).click();
  await expect(page.locator('.page-heading h1')).toHaveText(title);
  await page.getByRole('button', { name: 'Editions' }).click();
  await expect(page.getByRole('heading', { name: title + ' · Editions' })).toBeVisible();
}

async function seedChapter(page, record) {
  await page.evaluate(async input => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    await storage.repository('chapters').put({
      ...input,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    await storage.close();
  }, record);
}

test('creates independent editions and switching never overwrites another manuscript', async ({ page }) => {
  await openBookEditions(page);
  const context = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const book = (await storage.repository('books').getAll()).find(item => item.title === 'Edition Test Book');
    const standard = (await storage.repository('editions').getAll()).find(item => item.bookId === book.id);
    await storage.close();
    return { bookId: book.id, standardEditionId: standard.id };
  });
  await seedChapter(page, {
    id: 'edition-standard-chapter',
    bookId: context.bookId,
    editionId: context.standardEditionId,
    title: 'Original manuscript chapter',
    text: 'The original edition must remain unchanged.',
  });

  await page.getByRole('button', { name: '＋ New edition' }).click();
  const form = page.locator('form[data-module-form="edition-editor"]');
  await form.locator('[name="title"]').fill('Telugu Edition');
  await form.locator('[name="description"]').fill('A separate Telugu manuscript.');
  await form.locator('[name="language"]').fill('Telugu');
  await form.locator('[name="locale"]').fill('te-IN');
  await form.getByRole('button', { name: 'Create edition' }).click();
  await expect(page.locator('.edition-current-panel').getByRole('heading', { name: 'Telugu Edition' })).toBeVisible();
  await expect(page.getByText('No chapters in this edition yet.')).toBeVisible();

  const secondEditionId = await page.evaluate(async bookId => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const editions = (await storage.repository('editions').getAll()).filter(item => item.bookId === bookId);
    const second = editions.find(item => item.title === 'Telugu Edition');
    await storage.close();
    return second.id;
  }, context.bookId);
  await seedChapter(page, {
    id: 'edition-telugu-chapter',
    bookId: context.bookId,
    editionId: secondEditionId,
    title: 'Telugu manuscript chapter',
    text: 'ఈ తెలుగు మాన్యుస్క్రిప్ట్ వేరుగా ఉంటుంది.',
  });
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByText('Telugu manuscript chapter')).toBeVisible();

  await page.getByRole('button', { name: 'Switch to Standard Edition' }).click();
  await expect(page.getByText('Original manuscript chapter')).toBeVisible();
  await expect(page.getByText('Telugu manuscript chapter')).toHaveCount(0);
  await page.getByRole('button', { name: 'Switch to Telugu Edition' }).click();
  await expect(page.getByText('Telugu manuscript chapter')).toBeVisible();
  await expect(page.getByText('Original manuscript chapter')).toHaveCount(0);

  const saved = await page.evaluate(async ({ bookId, standardEditionId, secondEditionId }) => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapters = (await storage.repository('chapters').getAll()).filter(item => item.bookId === bookId);
    const output = {
      original: chapters.find(item => item.id === 'edition-standard-chapter'),
      translated: chapters.find(item => item.id === 'edition-telugu-chapter'),
      standardEditionId,
      secondEditionId,
    };
    await storage.close();
    return output;
  }, { ...context, secondEditionId });
  expect(saved.original.text).toBe('The original edition must remain unchanged.');
  expect(saved.original.editionId).toBe(context.standardEditionId);
  expect(saved.translated.text).toBe('ఈ తెలుగు మాన్యుస్క్రిప్ట్ వేరుగా ఉంటుంది.');
  expect(saved.translated.editionId).toBe(secondEditionId);
});

test('edits metadata, sets a default, archives and restores without deleting edition chapters', async ({ page }) => {
  await openBookEditions(page, 'Edition Lifecycle Book');
  await page.getByRole('button', { name: '＋ New edition' }).click();
  let form = page.locator('form[data-module-form="edition-editor"]');
  await form.locator('[name="title"]').fill('Revised Edition');
  await form.locator('[name="description"]').fill('First description.');
  await form.getByRole('button', { name: 'Create edition' }).click();
  const ids = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const book = (await storage.repository('books').getAll()).find(item => item.title === 'Edition Lifecycle Book');
    const editions = (await storage.repository('editions').getAll()).filter(item => item.bookId === book.id);
    const result = { bookId: book.id, secondId: editions.find(item => item.title === 'Revised Edition').id };
    await storage.close();
    return result;
  });
  await page.locator('[data-edition-action="edit"][data-edition-id="' + ids.secondId + '"]').click();
  form = page.locator('form[data-module-form="edition-editor"]');
  await form.locator('[name="description"]').fill('Updated edition description.');
  await form.locator('[name="locale"]').fill('en-IN');
  await form.getByRole('button', { name: 'Save edition' }).click();
  await expect(page.locator('.edition-card[data-edition-id="' + ids.secondId + '"]').getByText('Updated edition description.')).toBeVisible();

  await seedChapter(page, {
    id: 'archived-edition-chapter',
    bookId: ids.bookId,
    editionId: ids.secondId,
    title: 'Chapter kept through archive',
    text: 'This manuscript must remain saved while its edition is archived.',
  });
  await page.locator('[data-edition-action="default"][data-edition-id="' + ids.secondId + '"]').click();
  await expect(page.getByText('Default opening edition').first()).toBeVisible();

  await page.locator('[data-edition-action="archive"][data-edition-id="' + ids.secondId + '"]').click();
  const archived = page.locator('.edition-card[data-edition-id="' + ids.secondId + '"]');
  await expect(archived.getByText('Archived')).toBeVisible();
  await expect(archived.getByRole('button', { name: 'Switch to Revised Edition' })).toHaveCount(0);
  await archived.getByRole('button', { name: 'Restore' }).click();
  await expect(archived.getByText('Archived')).toHaveCount(0);
  await expect(archived.getByRole('button', { name: 'Switch to Revised Edition' })).toBeVisible();
  const retained = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapter = await storage.repository('chapters').get('archived-edition-chapter');
    await storage.close();
    return chapter;
  });
  expect(retained.text).toBe('This manuscript must remain saved while its edition is archived.');
  expect(retained.editionId).toBe(ids.secondId);
  await archived.getByRole('button', { name: 'Set as default' }).click();
  await expect(archived.getByText('Default opening edition')).toBeVisible();

  const book = await page.evaluate(async id => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const record = await storage.repository('books').get(id);
    await storage.close();
    return record;
  }, ids.bookId);
  expect(book.defaultEditionId).toBe(ids.secondId);
});

test('does not allow archiving the final available edition and keeps book-level records shared', async ({ page }) => {
  await openBookEditions(page, 'Shared Data Book');
  const info = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const book = (await storage.repository('books').getAll()).find(item => item.title === 'Shared Data Book');
    const edition = (await storage.repository('editions').getAll()).find(item => item.bookId === book.id);
    await storage.repository('storyBible').put({
      id: 'shared-bible-record', bookId: book.id, title: 'Shared canon',
    });
    await storage.close();
    return { bookId: book.id, editionId: edition.id };
  });
  const onlyCard = page.locator('.edition-card[data-edition-id="' + info.editionId + '"]');
  await expect(onlyCard.getByRole('button', { name: 'Archive' })).toBeDisabled();
  await onlyCard.getByRole('button', { name: 'Edit details' }).click();
  const form = page.locator('form[data-module-form="edition-editor"]');
  await form.locator('[name="title"]').fill('Standard Edition Updated');
  await form.getByRole('button', { name: 'Save edition' }).click();
  const shared = await page.evaluate(async bookId => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const bible = await storage.repository('storyBible').get('shared-bible-record');
    const chapterCount = (await storage.repository('chapters').getAll()).filter(item => item.bookId === bookId).length;
    await storage.close();
    return { bible, chapterCount };
  }, info.bookId);
  expect(shared.bible.bookId).toBe(info.bookId);
  expect(Object.hasOwn(shared.bible, 'editionId')).toBe(false);
  expect(shared.chapterCount).toBe(0);
});

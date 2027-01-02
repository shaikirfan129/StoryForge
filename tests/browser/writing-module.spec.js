import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function openBookInChapters(page, title) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#library');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await page.getByRole('button', { name: /New book/ }).click();
  const form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill(title);
  await form.locator('[name="author"]').fill('Module 06 Author');
  await form.getByRole('button', { name: 'Create book' }).click();
  await page.getByRole('button', { name: 'Open ' + title }).click();
  await expect(page.locator('.page-heading h1')).toHaveText(title);
  await page.getByRole('button', { name: 'Chapters' }).click();
  await expect(page.getByRole('heading', { name: title + ' · Chapters' })).toBeVisible();
}

async function createChapter(page, title) {
  await page.getByRole('button', { name: /New chapter/ }).click();
  const form = page.locator('form[data-module-form="new-chapter"]');
  await form.locator('[name="title"]').fill(title);
  await form.getByRole('button', { name: 'Create chapter' }).click();
  await expect(page.locator('.writing-editor__identity h1')).toHaveText(title);
}

test('creates a chapter, opens in Reading Mode and flushes unsaved writing before navigation', async ({ page }) => {
  await openBookInChapters(page, 'Reading Mode Book');
  await expect(page.getByText('This edition has no chapters yet.')).toBeVisible();

  await createChapter(page, 'The First Chapter');
  await expect(page.getByText('READING MODE', { exact: true })).toBeVisible();
  await expect(page.getByText('This chapter is empty. Switch to Writing Mode to begin.')).toBeVisible();

  await page.getByRole('button', { name: /Write/ }).click();
  const editor = page.locator('[data-writing-editor]');
  await editor.fill('A quiet morning opened the story.\n\nBy noon, everything had changed.');
  await expect(page.locator('[data-word-count]')).toHaveText('11 words');

  // Navigate away before the autosave delay. The shell must wait for Module 06 to flush.
  await page.getByRole('button', { name: /Chapters/ }).click();
  await expect(page.getByRole('heading', { name: 'Reading Mode Book · Chapters' })).toBeVisible();
  await expect(page.getByText('The First Chapter')).toBeVisible();

  const saved = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapters = await storage.repository('chapters').getAll();
    const chapter = chapters.find(item => item.title === 'The First Chapter');
    const result = chapter && {
      bookId: chapter.bookId,
      editionId: chapter.editionId,
      content: chapter.content,
      wordCount: chapter.wordCount,
      order: chapter.order,
    };
    await storage.close();
    return result;
  });
  expect(saved.bookId).toBeTruthy();
  expect(saved.editionId).toBeTruthy();
  expect(saved.content).toBe('A quiet morning opened the story.\n\nBy noon, everything had changed.');
  expect(saved.wordCount).toBe(11);
  expect(saved.order).toBe(1);

  await page.locator('[data-writing-action="open-chapter"]').filter({ hasText: 'The First Chapter' }).click();
  await expect(page.locator('.writing-editor__identity h1')).toHaveText('The First Chapter');
  await expect(page.locator('.writing-reader')).toContainText('A quiet morning opened the story.');
  await expect(page.locator('.writing-reader')).toContainText('By noon, everything had changed.');

  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.locator('#app')).toHaveAttribute('data-current-route', 'editor');
  await expect(page.locator('.writing-reader')).toContainText('A quiet morning opened the story.');
});

test('keeps chapter collections isolated when the active edition changes', async ({ page }) => {
  await openBookInChapters(page, 'Edition Isolation Book');
  await createChapter(page, 'Original English Chapter');
  await page.getByRole('button', { name: /Write/ }).click();
  await page.locator('[data-writing-editor]').fill('This belongs to the original edition.');
  await page.getByRole('button', { name: /Chapters/ }).click();
  await expect(page.getByText('Original English Chapter')).toBeVisible();

  await page.getByRole('button', { name: 'Change edition' }).click();
  await expect(page.getByRole('heading', { name: 'Edition Isolation Book · Editions' })).toBeVisible();
  await page.getByRole('button', { name: /New edition/ }).click();
  const editionForm = page.locator('form[data-module-form="edition-editor"]');
  await editionForm.locator('[name="title"]').fill('Telugu Edition');
  await editionForm.locator('[name="language"]').fill('Telugu');
  await editionForm.locator('[name="locale"]').fill('te-IN');
  await editionForm.getByRole('button', { name: 'Create edition' }).click();
  await expect(page.locator('.edition-current-panel').getByRole('heading', { name: 'Telugu Edition' })).toBeVisible();

  await page.getByRole('button', { name: 'Back to Book Overview' }).click();
  await page.getByRole('button', { name: 'Chapters' }).click();
  await expect(page.getByRole('heading', { name: 'Edition Isolation Book · Chapters' })).toBeVisible();
  await createChapter(page, 'Telugu Chapter');
  await page.getByRole('button', { name: /Write/ }).click();
  await page.locator('[data-writing-editor]').fill('This chapter belongs only to Telugu Edition.');
  await page.getByRole('button', { name: /Chapters/ }).click();
  await expect(page.getByText('Telugu Chapter')).toBeVisible();

  await page.getByRole('button', { name: 'Change edition' }).click();
  await page.getByRole('button', { name: 'Switch to Standard Edition' }).click();
  await page.getByRole('button', { name: 'Back to Book Overview' }).click();
  await page.getByRole('button', { name: 'Chapters' }).click();
  await expect(page.getByText('Original English Chapter')).toBeVisible();
  await expect(page.getByText('Telugu Chapter')).toHaveCount(0);

  await page.getByRole('button', { name: 'Change edition' }).click();
  await page.getByRole('button', { name: 'Switch to Telugu Edition' }).click();
  await page.getByRole('button', { name: 'Back to Book Overview' }).click();
  await page.getByRole('button', { name: 'Chapters' }).click();
  await expect(page.getByText('Telugu Chapter')).toBeVisible();
  await expect(page.getByText('Original English Chapter')).toHaveCount(0);
});

test('restores a useful book picker when Chapters is opened without an active book', async ({ page }) => {
  await openBookInChapters(page, 'Book Picker Test');
  await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    await storage.setMetadata('library.activeBookId', null);
    await storage.close();
  });
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'Choose a book.' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Book Picker Test/ })).toBeVisible();
});

test('autosaves manuscript changes after an idle pause', async ({ page }) => {
  await openBookInChapters(page, 'Autosave Book');
  await createChapter(page, 'Autosave Chapter');
  await page.getByRole('button', { name: /Write/ }).click();
  await page.locator('[data-writing-editor]').fill('Autosave should persist this paragraph after a short pause.');
  await expect(page.locator('[data-save-status]')).toHaveText('Saved', { timeout: 5000 });

  const saved = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapter = (await storage.repository('chapters').getAll()).find(item => item.title === 'Autosave Chapter');
    const result = chapter && { content: chapter.content, wordCount: chapter.wordCount };
    await storage.close();
    return result;
  });
  expect(saved.content).toBe('Autosave should persist this paragraph after a short pause.');
  expect(saved.wordCount).toBe(9);
});

test('persists chapter ordering within the active edition', async ({ page }) => {
  await openBookInChapters(page, 'Chapter Ordering Book');
  await createChapter(page, 'First Chapter');
  await page.getByRole('button', { name: /Chapters/ }).click();
  await createChapter(page, 'Second Chapter');
  await page.getByRole('button', { name: /Chapters/ }).click();

  await page.getByRole('button', { name: 'Move Second Chapter up' }).click();
  const cards = page.locator('.writing-chapter-card');
  await expect(cards.nth(0).locator('.writing-chapter-card__copy strong')).toHaveText('Second Chapter');
  await expect(cards.nth(1).locator('.writing-chapter-card__copy strong')).toHaveText('First Chapter');

  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  const reloadedCards = page.locator('.writing-chapter-card');
  await expect(reloadedCards.nth(0).locator('.writing-chapter-card__copy strong')).toHaveText('Second Chapter');
  await expect(reloadedCards.nth(1).locator('.writing-chapter-card__copy strong')).toHaveText('First Chapter');
});
test('deletes only the selected chapter after confirmation and keeps other edition data', async ({ page }) => {
  await openBookInChapters(page, 'Chapter Deletion Book');
  await createChapter(page, 'Keep This Chapter');
  await page.getByRole('button', { name: /Chapters/ }).click();
  await createChapter(page, 'Delete This Chapter');
  await page.getByRole('button', { name: /Chapters/ }).click();

  const identities = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const bookId = await storage.getMetadata('library.activeBookId');
    const editionId = await storage.getMetadata('editions.active:' + bookId);
    await storage.repository('chapters').put({
      id: 'chapter-from-another-edition',
      bookId, editionId: 'different-edition',
      title: 'Another edition chapter', content: 'Keep this edition separate.',
      order: 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    await storage.repository('chapters').put({
      id: 'chapter-from-another-book',
      bookId: 'different-book', editionId: 'different-book-edition',
      title: 'Another book chapter', content: 'Keep this other book separate.',
      order: 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    const target = (await storage.repository('chapters').getAll()).find(item => item.title === 'Delete This Chapter');
    await storage.close();
    return { bookId, editionId, targetId: target.id };
  });

  const targetCard = page.locator('.writing-chapter-card[data-chapter-id="' + identities.targetId + '"]');
  const keptCard = page.locator('.writing-chapter-card').filter({ hasText: 'Keep This Chapter' });
  await expect(targetCard).toBeVisible();
  await expect(keptCard).toBeVisible();

  page.once('dialog', dialog => dialog.dismiss());
  await targetCard.getByRole('button', { name: 'Delete chapter: Delete This Chapter' }).click();
  await expect(targetCard).toBeVisible();

  page.once('dialog', dialog => {
    expect(dialog.message()).toContain('Permanently delete "Delete This Chapter"');
    return dialog.accept();
  });
  await targetCard.getByRole('button', { name: 'Delete chapter: Delete This Chapter' }).click();
  await expect(targetCard).toHaveCount(0);
  await expect(keptCard).toBeVisible();
  await expect(page.getByText(/Chapter deleted permanently/)).toBeVisible();

  const snapshot = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const records = await storage.repository('chapters').getAll();
    const bookId = await storage.getMetadata('library.activeBookId');
    const editionId = await storage.getMetadata('editions.active:' + bookId);
    const activeChapterId = await storage.getMetadata('chapters.active:' + bookId + ':' + editionId);
    await storage.close();
    return { records, activeChapterId };
  });
  expect(snapshot.records.some(item => item.id === identities.targetId)).toBe(false);
  expect(snapshot.records.some(item => item.title === 'Keep This Chapter' && item.bookId === identities.bookId && item.editionId === identities.editionId)).toBe(true);
  expect(snapshot.records.some(item => item.id === 'chapter-from-another-edition')).toBe(true);
  expect(snapshot.records.some(item => item.id === 'chapter-from-another-book')).toBe(true);
  expect(snapshot.activeChapterId).toBeNull();
});

test('replaces the open chapter from an uploaded file without creating another chapter', async ({ page }) => {
  await openBookInChapters(page, 'Chapter File Replacement Book');
  await createChapter(page, 'Chapter To Replace');
  await page.getByRole('button', { name: /Chapters/ }).click();
  await createChapter(page, 'Chapter To Preserve');
  await page.getByRole('button', { name: /Chapters/ }).click();
  await page.locator('[data-writing-action="open-chapter"]').filter({ hasText: 'Chapter To Replace' }).click();

  await page.getByRole('button', { name: /Write/ }).click();
  const editor = page.locator('[data-writing-editor]');
  await editor.fill('Old manuscript text that will be replaced.');
  await expect(page.locator('[data-save-status]')).toHaveText('Saved', { timeout: 5000 });

  const before = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapter = (await storage.repository('chapters').getAll()).find(item => item.title === 'Chapter To Replace');
    const result = {
      id: chapter.id, bookId: chapter.bookId, editionId: chapter.editionId,
      order: chapter.order, title: chapter.title,
    };
    await storage.close();
    return result;
  });

  const uploadedText = '# Replaced chapter\n\nThe uploaded manuscript takes the place of the old text.';
  const fileInput = page.getByLabel('Choose replacement chapter file');
  await fileInput.setInputFiles({
    name: 'replacement.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(uploadedText, 'utf8'),
  });
  await expect(page.getByRole('region', { name: 'Replacement file preview' })).toBeVisible();
  await expect(editor).toHaveValue('Old manuscript text that will be replaced.');

  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Replace current chapter' }).click();
  await expect(editor).toHaveValue('Old manuscript text that will be replaced.');
  await expect(page.getByRole('region', { name: 'Replacement file preview' })).toBeVisible();

  page.once('dialog', dialog => {
    expect(dialog.message()).toContain('Replace the manuscript in "Chapter To Replace"');
    return dialog.accept();
  });
  await page.getByRole('button', { name: 'Replace current chapter' }).click();
  await expect(editor).toHaveValue(uploadedText);
  await expect(page.getByText(/Replaced the manuscript in "Chapter To Replace"/)).toBeVisible();

  const after = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const records = await storage.repository('chapters').getAll();
    const current = records.find(item => item.title === 'Chapter To Replace');
    const result = {
      current,
      countForBook: records.filter(item => item.bookId === current.bookId && item.editionId === current.editionId).length,
      kept: records.find(item => item.title === 'Chapter To Preserve'),
    };
    await storage.close();
    return result;
  });
  expect(after.current.id).toBe(before.id);
  expect(after.current.bookId).toBe(before.bookId);
  expect(after.current.editionId).toBe(before.editionId);
  expect(after.current.order).toBe(before.order);
  expect(after.current.title).toBe(before.title);
  expect(after.current.content).toBe(uploadedText);
  expect(after.current.wordCount).toBe(12);
  expect(after.countForBook).toBe(2);
  expect(after.kept.title).toBe('Chapter To Preserve');
});


test('replaces the open chapter from an uploaded ODT document', async ({ page }) => {
  await openBookInChapters(page, 'OpenDocument Replacement Book');
  await createChapter(page, 'ODT Chapter');
  await page.getByRole('button', { name: /Write/ }).click();
  const editor = page.locator('[data-writing-editor]');
  await editor.fill('Old ODT chapter draft.');
  await expect(page.locator('[data-save-status]')).toHaveText('Saved', { timeout: 5000 });

  const before = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapter = (await storage.repository('chapters').getAll()).find(item => item.title === 'ODT Chapter');
    const identity = { id: chapter.id, bookId: chapter.bookId, editionId: chapter.editionId, order: chapter.order };
    await storage.close();
    return identity;
  });

  const odt = readFileSync(new URL('../fixtures/sample-chapter.odt', import.meta.url));
  await page.getByLabel('Choose replacement chapter file').setInputFiles({
    name: 'replacement.odt',
    mimeType: 'application/vnd.oasis.opendocument.text',
    buffer: odt,
  });
  await expect(page.getByRole('region', { name: 'Replacement file preview' })).toBeVisible();
  await expect(page.getByText('replacement.odt')).toBeVisible();

  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Replace current chapter' }).click();
  const expected = 'Chapter Six\n\nA new beginning.\n\nShe said:   “Hello.”\nThen left.\n\nFinal paragraph.';
  await expect(editor).toHaveValue(expected);
  await expect(page.getByText(/Replaced the manuscript in "ODT Chapter"/)).toBeVisible();

  const after = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const records = await storage.repository('chapters').getAll();
    const chapter = records.find(item => item.title === 'ODT Chapter');
    const result = {
      id: chapter.id,
      bookId: chapter.bookId,
      editionId: chapter.editionId,
      order: chapter.order,
      content: chapter.content,
      wordCount: chapter.wordCount,
      chapterCount: records.filter(item => item.bookId === chapter.bookId && item.editionId === chapter.editionId).length,
    };
    await storage.close();
    return result;
  });
  expect(after).toEqual({
    ...before,
    content: expected,
    wordCount: 12,
    chapterCount: 1,
  });
});

test('rejects unsupported chapter upload files without changing the open chapter', async ({ page }) => {
  await openBookInChapters(page, 'Unsupported Upload Book');
  await createChapter(page, 'Safe Existing Chapter');
  await page.getByRole('button', { name: /Write/ }).click();
  const editor = page.locator('[data-writing-editor]');
  await editor.fill('Keep this manuscript exactly as it is.');
  await expect(page.locator('[data-save-status]')).toHaveText('Saved', { timeout: 5000 });

  await page.getByLabel('Choose replacement chapter file').setInputFiles({
    name: 'chapter.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 fake upload'),
  });
  await expect(page.getByText(/Unsupported chapter file/i)).toBeVisible();
  await expect(editor).toHaveValue('Keep this manuscript exactly as it is.');

  const saved = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapter = (await storage.repository('chapters').getAll()).find(item => item.title === 'Safe Existing Chapter');
    const content = chapter.content;
    await storage.close();
    return content;
  });
  expect(saved).toBe('Keep this manuscript exactly as it is.');
});

test('clearing a legacy manuscript stays cleared after save and reload', async ({ page }) => {
  await openBookInChapters(page, 'Legacy Clearing Book');
  const identity = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const bookId = await storage.getMetadata('library.activeBookId');
    const editionId = await storage.getMetadata('editions.active:' + bookId);
    await storage.repository('chapters').put({
      id: 'legacy-clear-chapter',
      bookId,
      editionId,
      title: 'Legacy Chapter',
      text: 'Old legacy manuscript text.',
      wordCount: 4,
      order: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    await storage.close();
    return { bookId, editionId };
  });
  expect(identity.bookId).toBeTruthy();
  expect(identity.editionId).toBeTruthy();

  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await page.locator('[data-writing-action="open-chapter"][data-chapter-id="legacy-clear-chapter"]').click();
  await expect(page.locator('.writing-reader')).toContainText('Old legacy manuscript text.');

  await page.getByRole('button', { name: /Write/ }).click();
  await page.locator('[data-writing-editor]').fill('');
  await expect(page.locator('[data-word-count]')).toHaveText('0 words');
  await expect(page.locator('[data-save-status]')).toHaveText('Saved', { timeout: 5000 });
  await page.getByRole('button', { name: 'Reading Mode' }).click();
  await expect(page.locator('.writing-reader')).toContainText('This chapter is empty.');

  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.locator('.writing-reader')).toContainText('This chapter is empty.');
  const saved = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapter = await storage.repository('chapters').get('legacy-clear-chapter');
    const result = { content: chapter.content, legacyText: chapter.text, wordCount: chapter.wordCount };
    await storage.close();
    return result;
  });
  expect(saved).toEqual({ content: '', legacyText: 'Old legacy manuscript text.', wordCount: 0 });
});

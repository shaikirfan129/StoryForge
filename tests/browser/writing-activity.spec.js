import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
});

async function seedActivityData(page) {
  await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const now = Date.now();
    const book = {
      id: 'activity-book',
      title: 'Activity Test Book',
      defaultEditionId: 'activity-edition',
      status: 'in-progress',
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };
    const edition = {
      id: 'activity-edition',
      bookId: book.id,
      title: 'Standard Edition',
      isDefault: true,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };
    const chapter = {
      id: 'activity-chapter',
      bookId: book.id,
      editionId: edition.id,
      title: 'Opening Chapter',
      content: 'One two three four.',
      wordCount: 999,
      order: 1,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };
    const startedAt = new Date(now - 5 * 60 * 1000);
    const endedAt = new Date(now - 60 * 1000);
    await storage.repository('books').put(book);
    await storage.repository('editions').put(edition);
    await storage.repository('chapters').put(chapter);
    await storage.repository('writingSessions').put({
      id: 'activity-session',
      bookId: book.id,
      editionId: edition.id,
      chapterId: chapter.id,
      bookTitle: book.title,
      editionTitle: edition.title,
      chapterTitle: chapter.title,
      startedAt: startedAt.toISOString(),
      lastActivityAt: endedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      startWordCount: 0,
      endWordCount: 3,
      wordsWritten: 3,
      durationMs: 240000,
      status: 'completed',
      createdAt: startedAt.toISOString(),
      updatedAt: endedAt.toISOString(),
    });
    await storage.setMetadata('library.activeBookId', book.id);
    await storage.setMetadata('editions.active:' + book.id, edition.id);
    await storage.setMetadata('chapters.active:' + book.id + ':' + edition.id, chapter.id);
    await storage.close();
  });
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
}

test('Writing Activity renders real book, edition, chapter and session values', async ({ page }) => {
  await seedActivityData(page);
  await page.goto('/#activity');

  await expect(page.getByRole('heading', { name: 'Writing activity' })).toBeVisible();
  await expect(page.locator('[data-activity-value="book-words"]')).toHaveText('4');
  await expect(page.locator('[data-activity-value="edition-words"]')).toHaveText('4');
  await expect(page.locator('[data-activity-value="today-words"]')).toHaveText('3');
  await expect(page.locator('.activity-chapter__words')).toContainText('4');
  await expect(page.getByText('Opening Chapter').first()).toBeVisible();
  await expect(page.getByText('Activity Test Book · Standard Edition').first()).toBeVisible();
});

test('Module 06 edits create a session and chapter deletion recalculates current totals only', async ({ page }) => {
  await seedActivityData(page);
  await page.goto('/#editor');
  await expect(page.getByRole('button', { name: '✎ Write' })).toBeVisible();
  await page.getByRole('button', { name: '✎ Write' }).click();

  const editor = page.locator('[data-writing-editor]');
  await expect(editor).toBeVisible();
  await editor.fill('One two three four five six.');
  await expect(page.locator('[data-save-status]')).toHaveText('Saved', { timeout: 10000 });

  await page.locator('button[data-route="activity"]').click();
  await expect(page.locator('[data-activity-value="book-words"]')).toHaveText('6');
  await expect(page.locator('[data-activity-value="today-words"]')).toHaveText('5');

  const sessionResult = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const sessions = await storage.repository('writingSessions').getAll();
    await storage.close();
    return sessions.map(item => ({
      wordsWritten: item.wordsWritten,
      chapterId: item.chapterId,
      status: item.status,
    }));
  });
  expect(sessionResult).toHaveLength(2);
  expect(sessionResult.some(item =>
    item.chapterId === 'activity-chapter' && item.wordsWritten === 2 && item.status === 'completed',
  )).toBe(true);

  await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    await storage.repository('chapters').delete('activity-chapter');
    await storage.close();
  });
  await page.locator('button[data-activity-action="refresh"]').click();
  await expect(page.locator('[data-activity-value="book-words"]')).toHaveText('0');
  await expect(page.locator('[data-activity-value="edition-words"]')).toHaveText('0');
  await expect(page.locator('[data-activity-value="today-words"]')).toHaveText('5');
  await expect(page.getByText('Opening Chapter').last()).toBeVisible();
});

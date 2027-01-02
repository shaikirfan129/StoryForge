import { test, expect } from '@playwright/test';

async function openBookInChapters(page, title) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#library');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await page.getByRole('button', { name: /New book/ }).click();
  const form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill(title);
  await form.locator('[name="author"]').fill('Module 10 Author');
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

test('tracks saved writing sessions, goals and actual manuscript totals after chapter deletion', async ({ page }) => {
  const title = 'Activity Integrity Book';
  await openBookInChapters(page, title);
  await createChapter(page, 'Opening Chapter');
  await page.getByRole('button', { name: /Write/ }).click();

  const editor = page.locator('[data-writing-editor]');
  await editor.fill('The old gate stood.');
  await expect(page.locator('[data-save-status]')).toHaveText('Saved', { timeout: 7000 });

  await editor.fill('The new gate stands open.');
  await expect(page.locator('[data-save-status]')).toHaveText('Saved', { timeout: 7000 });

  const beforeDelete = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapters = await storage.repository('chapters').getAll();
    const sessions = await storage.repository('writingSessions').getAll();
    const chapter = chapters.find(item => item.title === 'Opening Chapter');
    const session = sessions.find(item => item.chapterId === chapter?.id);
    const result = {
      chapterWords: chapter?.wordCount,
      content: chapter?.content,
      sessionStatus: session?.status,
      wordsAdded: session?.wordsAdded,
      wordsRemoved: session?.wordsRemoved,
      netWords: session?.netWords,
      editCount: session?.editCount,
      activityEntryCount: session?.activityEntries?.length ?? 0,
    };
    await storage.close();
    return result;
  });
  expect(beforeDelete).toEqual({
    chapterWords: 5,
    content: 'The new gate stands open.',
    sessionStatus: 'active',
    wordsAdded: 7,
    wordsRemoved: 2,
    netWords: 5,
    editCount: 2,
    activityEntryCount: 2,
  });

  // Reload the Activity route: a session left active by a closed tab must be
  // finalised as interrupted using its last real editing timestamp.
  await page.goto('/#activity');
  // Reload the actual application so the new runtime must recover the
  // persisted active session and mark it interrupted at lastActivityAt.
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('5', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.writing-activity-session').getByText('Opening Chapter', { exact: true })).toBeVisible();
  await expect(page.getByText('+7')).toBeVisible();
  await expect(page.getByText('−2')).toBeVisible();
  await expect(page.getByText('net +5')).toBeVisible();
  await expect(page.getByText(/Interrupted/)).toBeVisible();

  const goals = page.locator('form[data-module-form="writing-goals"]');
  await goals.locator('[name="dailyWordGoal"]').fill('5');
  await goals.locator('[name="weeklyWordGoal"]').fill('5');
  await goals.getByRole('button', { name: 'Save writing targets' }).click();
  await expect(page.getByRole('progressbar', { name: 'Daily word goal' })).toHaveAttribute('aria-valuenow', '5');
  await expect(page.getByRole('progressbar', { name: 'Weekly word goal' })).toHaveAttribute('aria-valuenow', '5');
  await expect(page.getByText('Goal reached').first()).toBeVisible();

  const sessionCountBeforeDelete = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const sessions = await storage.repository('writingSessions').getAll();
    await storage.close();
    return sessions.length;
  });
  expect(sessionCountBeforeDelete).toBe(1);

  await page.goto('/#chapters');
  await expect(page.getByRole('heading', { name: title + ' · Chapters' })).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete chapter: Opening Chapter' }).click();
  await expect(page.getByText('This edition has no chapters yet.')).toBeVisible();

  await page.goto('/#activity');
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('0', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('No chapters in this edition yet.')).toBeVisible();
  await expect(page.getByText('+7')).toBeVisible();
  await expect(page.getByText('−2')).toBeVisible();
  await expect(page.getByText('net +5')).toBeVisible();

  const afterDelete = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const chapters = await storage.repository('chapters').getAll();
    const sessions = await storage.repository('writingSessions').getAll();
    const result = { chapterCount: chapters.filter(item => item.title === 'Opening Chapter').length, sessionCount: sessions.length, wordsAdded: sessions[0]?.wordsAdded };
    await storage.close();
    return result;
  });
  expect(afterDelete).toEqual({ chapterCount: 0, sessionCount: 1, wordsAdded: 7 });
});

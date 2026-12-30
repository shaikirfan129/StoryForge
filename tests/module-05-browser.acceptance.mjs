import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await context.addInitScript(() => localStorage.setItem('storyforge.library.v1', JSON.stringify({
    books: [{ id: 'edition-legacy-book', title: 'Edition Acceptance Novel', author: 'Acceptance Author',
      synopsis: 'A book used to verify edition isolation.', kind: 'standalone',
      chapters: [{ id: 'legacy-standard-chapter', title: 'Original Chapter',
        text: '<p>Original Standard Edition manuscript remains intact.</p>' }] }]
  })));
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', async dialog => {
    if (dialog.type() === 'prompt') {
      if (dialog.message().includes('Edition name')) await dialog.accept('Revised Edition — Edited');
      else if (dialog.message().includes('description')) await dialog.accept('A separately maintained revision.');
      else await dialog.accept('Revised Edition');
    } else await dialog.accept();
  });

  await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Library' }).click();
  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Edition Acceptance Novel' }).click();
  await page.locator('#module06MainEdition').click();
  assert.equal(await page.locator('[data-module06-edition]').count(), 1);
  await page.locator('[data-module06-edition]').first().click();
  assert.match(await page.locator('#module06EditionTitle').textContent(), /Standard Edition/);
  await page.locator('[data-module06-chapter]').first().click();
  await page.locator('#writeMode').click();
  assert.match(await page.locator('#chapterEditor').innerText(), /Original Standard Edition manuscript remains intact/);
  await page.locator('#module06WorkspaceBack').click();
  await page.locator('#module06BackEditions').click();

  // Create an independent edition and write two independent chapters.
  await page.locator('#module06NewEdition').click();
  await page.locator('#module06EditionName').fill('Revised Edition');
  await page.locator('#module06EditionDescription').fill('A separately maintained revision.');
  await page.locator('#module06NewEditionAuthor').fill('Edition Author');
  await page.locator('#module06EditionGenres').fill('Mystery, Drama');
  await page.locator('#module06EditionForm button[type=submit]').click();
  await page.locator('[data-module06-edition]').filter({ hasText: 'Revised Edition' }).click();
  assert.equal(await page.locator('[data-module06-chapter]').count(), 0);
  await page.locator('#module06AddChapterBtn').click();
  await page.locator('[data-module06-chapter]').first().click();
  await page.locator('#writeMode').click();
  await page.locator('#chapterEditor').fill('Revised edition content is stored separately.');
  await page.locator('#module06WorkspaceBack').click();
  await page.locator('#module06AddChapterBtn').click();
  await page.locator('[data-module06-chapter]').last().click();
  await page.locator('#writeMode').click();
  await page.locator('#chapterEditor').fill('Second revised chapter contains its own content.');
  await page.locator('#module06WorkspaceBack').click();

  const ids = await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0];
    return { standard: b.editions[0].id, revised: b.editions[1].id };
  });
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(saved.editions[1].author, 'Edition Author');
  assert.deepEqual(saved.editions[1].genres, ['Mystery', 'Drama']);
  assert.equal(saved.editions[1].chapters.length, 2);

  // Switching editions must preserve their separate chapter content.
  await page.locator('#module06BackEditions').click();
  await page.locator('[data-module06-edition]').filter({ hasText: 'Standard Edition' }).click();
  assert.equal(await page.locator('[data-module06-chapter]').count(), 1);
  await page.locator('[data-module06-edition]').first().click().catch(() => {});
  await page.locator('#module06BackEditions').click();
  await page.locator('[data-module06-edition]').filter({ hasText: 'Revised Edition' }).click();
  assert.equal(await page.locator('[data-module06-chapter]').count(), 2);

  // Rename and make it the default.
  await page.locator('#module06RenameEdition').click();
  assert.match(await page.locator('#module06EditionTitle').textContent(), /Revised Edition — Edited/);
  await page.locator('#module06DefaultEdition').click();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(saved.defaultEditionId, ids.revised);

  // Reopening the book keeps the chosen default edition.
  await page.locator('#backBtn').click();
  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Edition Acceptance Novel' }).click();
  await page.locator('#module06MainEdition').click();
  await page.locator('[data-module06-edition]').filter({ hasText: 'Revised Edition — Edited' }).click();

  // Archive and restore without losing chapters.
  await page.locator('#module06ArchiveEdition').click();
  assert.match(await page.locator('#module06EditionList').innerText(), /Archived/);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(saved.defaultEditionId, ids.standard);
  assert.equal(saved.editions.find(e => e.id === ids.revised).chapters.length, 2);
  await page.locator('[data-module06-edition]').filter({ hasText: 'Revised Edition — Edited' }).click();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(saved.editions.find(e => e.id === ids.revised).archivedAt, undefined);
  assert.equal(await page.locator('[data-module06-chapter]').count(), 2);

  // Export retains both editions and their manuscript data.
  await page.locator('#backBtn').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#exportBtn').click()]);
  const backup = JSON.parse(await (await import('node:fs/promises')).readFile(await download.path(), 'utf8'));
  const exported = backup.data.books.find(b => b.id === 'edition-legacy-book');
  assert.equal(exported.editions.length, 2);
  assert.match(exported.editions.find(e => e.id === ids.standard).chapters[0].text, /Original Standard Edition/);
  assert.equal(exported.editions.find(e => e.id === ids.revised).chapters.length, 2);

  // Deleting one edition must not damage the other.
  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Edition Acceptance Novel' }).click();
  await page.locator('#module06MainEdition').click();
  await page.locator('[data-module06-edition]').filter({ hasText: 'Revised Edition — Edited' }).click();
  await page.locator('#module06DeleteEdition').click();
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(saved.editions.length, 1);
  assert.equal(saved.editions[0].id, ids.standard);
  assert.match(saved.editions[0].chapters[0].text, /Original Standard Edition manuscript remains intact/);
  await page.locator('[data-module06-edition]').first().click();
  assert.equal(await page.locator('#module06DeleteEdition').isDisabled(), true);
  assert.deepEqual(errors, [], 'Edition management should not throw browser-side JavaScript errors.');
  await context.close();
} finally {
  await browser.close();
}

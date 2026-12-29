import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const errors = [];

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await context.addInitScript(() => {
    localStorage.setItem('storyforge.library.v1', JSON.stringify({
      books: [{
        id: 'edition-legacy-book',
        title: 'Edition Acceptance Novel',
        author: 'Acceptance Author',
        synopsis: 'A book used to verify edition isolation.',
        kind: 'standalone',
        chapters: [{
          id: 'legacy-standard-chapter',
          title: 'Original Chapter',
          text: '<p>Original Standard Edition manuscript remains intact.</p>'
        }]
      }]
    }));
  });

  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', async dialog => {
    if (dialog.type() === 'prompt') {
      if (dialog.message().includes('Name for the new edition')) {
        await dialog.accept('Revised Edition');
      } else if (dialog.message().includes('Edition name')) {
        await dialog.accept('Revised Edition — Edited');
      } else if (dialog.message().includes('description')) {
        await dialog.accept('A separately maintained revision.');
      } else {
        await dialog.accept('');
      }
      return;
    }
    await dialog.accept();
  });

  await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Library' }).click();
  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Edition Acceptance Novel' }).click();

  assert.equal(await page.locator('#editionSelect option').count(), 1);
  assert.match(await page.locator('#editionSelect option:checked').textContent(), /Standard Edition/);
  assert.equal(await page.locator('#chapterTitle').textContent(), 'Original Chapter');
  assert.match(await page.locator('#chapterEditor').innerText(), /Original Standard Edition manuscript remains intact/);

  // Creating an edition starts a separate manuscript and does not copy Standard chapters.
  await page.locator('#createEditionBtn').click();
  assert.equal(await page.locator('#editionSelect option').count(), 2);
  assert.match(await page.locator('#editionSelect option:checked').textContent(), /Revised Edition/);
  assert.equal(await page.locator('#chapterList button').count(), 1);
  assert.equal(await page.locator('#chapterEditor').innerText(), '');

  await page.locator('#chapterEditor').fill('Revised edition content is stored separately.');
  await page.locator('#addChapterBtn').click();
  await page.locator('#chapterEditor').fill('Second revised chapter contains its own content.');
  assert.equal(await page.locator('#chapterList button').count(), 2);

  const editionIds = await page.evaluate(() => {
    const book = JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0];
    return {
      standard: book.editions[0].id,
      revised: book.editions[1].id
    };
  });

  // Switching restores the selected edition's own chapter list and text.
  await page.locator('#editionSelect').selectOption(editionIds.standard);
  assert.equal(await page.locator('#chapterList button').count(), 1);
  assert.equal(await page.locator('#chapterTitle').textContent(), 'Original Chapter');
  assert.match(await page.locator('#chapterEditor').innerText(), /Original Standard Edition manuscript remains intact/);

  await page.locator('#editionSelect').selectOption(editionIds.revised);
  assert.equal(await page.locator('#chapterList button').count(), 2);
  assert.match(await page.locator('#chapterEditor').innerText(), /Revised edition content is stored separately/);

  // Rename metadata and select the edition as the book's default.
  await page.locator('#renameEditionBtn').click();
  assert.match(await page.locator('#editionSelect option:checked').textContent(), /Revised Edition — Edited/);
  assert.match(await page.locator('#editionDescription').textContent(), /separately maintained revision/);
  await page.locator('#setDefaultEditionBtn').click();

  const backupBeforeArchive = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(backupBeforeArchive.defaultEditionId, editionIds.revised);
  assert.equal(backupBeforeArchive.editions.find(edition => edition.id === editionIds.revised).chapters.length, 2);

  // The chosen default opens when the book is closed and opened again.
  await page.locator('#backBtn').click();
  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Edition Acceptance Novel' }).click();
  assert.equal(await page.locator('#editionSelect').inputValue(), editionIds.revised);
  assert.equal(await page.locator('#chapterList button').count(), 2);

  // Archiving preserves content and changes the default to a remaining active edition.
  await page.locator('#archiveEditionBtn').click();
  assert.equal(await page.locator('#editionSelect').inputValue(), editionIds.standard);
  assert.match(await page.locator('#editionSelect option').filter({ hasText: 'Archived' }).textContent(), /Archived/);
  const archivedBook = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(archivedBook.defaultEditionId, editionIds.standard);
  assert.equal(archivedBook.editions.find(edition => edition.id === editionIds.revised).chapters.length, 2);

  // Selecting an archived edition asks to restore it before opening it.
  await page.locator('#editionSelect').selectOption(editionIds.revised);
  assert.equal(await page.locator('#editionSelect').inputValue(), editionIds.revised);
  const restoredBook = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(restoredBook.editions.find(edition => edition.id === editionIds.revised).archivedAt, undefined);
  assert.equal(await page.locator('#chapterList button').count(), 2);

  // Export retains all editions and their independent chapter content.
  await page.locator('#backBtn').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#exportBtn').click()
  ]);
  const backupPath = await download.path();
  const backup = JSON.parse(await (await import('node:fs/promises')).readFile(backupPath, 'utf8'));
  const exportedBook = backup.data.books.find(book => book.id === 'edition-legacy-book');
  assert.equal(exportedBook.editions.length, 2);
  assert.match(exportedBook.editions.find(edition => edition.id === editionIds.standard).chapters[0].text, /Original Standard Edition/);
  assert.equal(exportedBook.editions.find(edition => edition.id === editionIds.revised).chapters.length, 2);

  // Deleting one edition leaves the other manuscript untouched.
  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Edition Acceptance Novel' }).click();
  await page.locator('#editionSelect').selectOption(editionIds.revised);
  await page.locator('#deleteEditionBtn').click();
  const remainingBook = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(remainingBook.editions.length, 1);
  assert.equal(remainingBook.editions[0].id, editionIds.standard);
  assert.match(remainingBook.editions[0].chapters[0].text, /Original Standard Edition manuscript remains intact/);
  assert.equal(await page.locator('#deleteEditionBtn').isDisabled(), true);
  assert.equal(await page.locator('#archiveEditionBtn').isDisabled(), true);

  assert.deepEqual(errors, [], 'Edition management should not throw browser-side JavaScript errors.');
  await context.close();
} finally {
  await browser.close();
}

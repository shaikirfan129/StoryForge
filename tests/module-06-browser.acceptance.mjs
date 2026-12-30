import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await context.addInitScript(() => localStorage.setItem('storyforge.library.v1', JSON.stringify({
    books: [{
      id: 'module06-book', title: 'Module 06 Acceptance', author: 'Book Author',
      synopsis: 'Book-level description', genres: ['Fantasy'], kind: 'standalone',
      bible: { 'Story Overview': 'Existing canon must remain.' },
      chapters: [{ id: 'chapter-standard', title: 'Opening Chapter', text: '<p>Existing manuscript survives.</p>' }]
    }]
  })));
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Library' }).click();
  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Module 06 Acceptance' }).click();

  assert.equal(await page.locator('#module06Home').isVisible(), true);
  assert.equal(await page.locator('#module06MainEdition').isVisible(), true);
  assert.equal(await page.locator('#module06StoryBible').isVisible(), true);
  assert.equal(await page.locator('#module06CharacterBibleTile').isVisible(), true);
  assert.equal(await page.locator('#chapterList button').count(), 0, 'Opening a book must not jump into a chapter.');

  await page.locator('#module06MainEdition').click();
  assert.equal(await page.locator('#module06EditionList [data-module06-edition]').count(), 1);
  assert.match(await page.locator('#module06EditionList').innerText(), /Standard Edition/);

  // Verify the migrated manuscript in its own Standard Edition before creating
  // a separate edition. New editions intentionally start with no chapters.
  await page.locator('[data-module06-edition]').filter({ hasText: 'Standard Edition' }).click();
  assert.equal(await page.locator('#module06ChapterCards [data-module06-chapter]').count(), 1);
  await page.locator('[data-module06-chapter]').click();
  assert.equal(await page.locator('#readingPane').isVisible(), true, 'Chapter opens in Reading Mode.');
  assert.equal(await page.locator('#chapterEditor').isVisible(), false);
  assert.match(await page.locator('#readingPane').innerText(), /Existing manuscript survives\./, 'Reading mode should show the selected chapter manuscript.');
  await page.locator('#writeMode').click();
  assert.equal(await page.locator('#chapterEditor').isVisible(), true, 'Edit switches to Writing Mode.');
  await page.locator('#module06WorkspaceBack').click();
  await page.locator('#module06BackEditions').click();

  await page.locator('#module06NewEdition').click();
  await page.locator('#module06EditionName').fill('Revised Edition');
  await page.locator('#module06EditionDescriptionInput').fill('A distinct manuscript edition.');
  await page.locator('#module06NewEditionAuthor').fill('Edition Author');
  await page.locator('#module06EditionGenresInput').fill('Mystery, Drama');
  await page.locator('#module06EditionForm button[type=submit]').click();
  assert.equal(await page.locator('#module06EditionList [data-module06-edition]').count(), 2);
  assert.match(await page.locator('#module06EditionList').innerText(), /Revised Edition/);

  await page.locator('[data-module06-edition]').filter({ hasText: 'Revised Edition' }).click();
  assert.match(await page.locator('#module06EditionTitle').innerText(), /Revised Edition/);
  assert.match(await page.locator('#module06EditionAuthor').innerText(), /Edition Author/);
  assert.match(await page.locator('#module06EditionGenres').innerText(), /Mystery/);
  assert.equal(await page.locator('#module06ChapterCards [data-module06-chapter]').count(), 0, 'A new edition must not inherit another edition’s chapters.');
  await page.locator('#module06AddChapterBtn').click();
  assert.equal(await page.locator('#module06ChapterCards [data-module06-chapter]').count(), 1);
  await page.locator('[data-module06-chapter]').click();
  assert.equal(await page.locator('#readingPane').isVisible(), true, 'New chapter opens in Reading Mode.');
  assert.equal(await page.locator('#chapterEditor').isVisible(), false);
  assert.equal((await page.locator('#readingPane').innerText()).trim(), '', 'A new chapter should start empty.');
  await page.locator('#writeMode').click();
  assert.equal(await page.locator('#chapterEditor').isVisible(), true, 'Edit switches to Writing Mode.');
  await page.locator('#chapterEditor').fill('New revised edition content.');
  await page.locator('#readMode').click();
  assert.match(await page.locator('#readingPane').innerText(), /New revised edition content/);

  // Leave the chapter, reopen it from the edition list, and confirm the saved
  // manuscript is restored in Reading Mode rather than showing stale/blank text.
  await page.locator('#module06WorkspaceBack').click();
  await page.locator('[data-module06-chapter]').click();
  assert.equal(await page.locator('#readingPane').isVisible(), true);
  assert.match(await page.locator('#readingPane').innerText(), /New revised edition content/, 'Manuscript must persist after closing and reopening its chapter.');

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(saved.bible['Story Overview'], 'Existing canon must remain.');
  assert.equal(saved.editions.length, 2);
  assert.match(saved.editions.find(e => e.name === 'Standard Edition').chapters[0].text, /Existing manuscript survives/);
  assert.equal(saved.editions.find(e => e.name === 'Revised Edition').author, 'Edition Author');
  assert.match(saved.editions.find(e => e.name === 'Revised Edition').chapters[0].text, /New revised edition content/);
  assert.deepEqual(errors, [], 'Module 06 should not produce browser-side errors.');
  await context.close();
} finally {
  await browser.close();
}

import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const errors = [];

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Library' }).click();
  await page.getByRole('button', { name: '＋ Create a story' }).click();
  await page.waitForTimeout(250);
  assert.deepEqual(errors, [], 'Application errors must not prevent the Create Story form from opening.');
  assert.equal(await page.locator('#storyFormDialog').evaluate(element => element.classList.contains('hidden')), false, 'Create Story should reveal its form overlay.');
  await page.locator('#storyTitleInput').fill('Acceptance Test Novel');
  await page.locator('#storySynopsisInput').fill('A browser acceptance test story.');
  assert.equal(await page.locator('#storySynopsisInput').inputValue(), 'A browser acceptance test story.');
  await page.locator('#storyAuthorInput').fill('StoryForge Test');
  await page.locator('#storyGenresInput').fill('Fantasy, Mystery, fantasy');
  await page.getByRole('button', { name: 'Create story' }).click();

  await page.getByRole('heading', { name: 'Book Overview' }).waitFor();
  assert.equal(await page.locator('#bookOverview').isVisible(), true, 'Book Overview remains visible on the Module 06 book home.');
  const createdBook = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
  assert.equal(createdBook.synopsis, 'A browser acceptance test story.');
  assert.match(await page.locator('#bookTitle').textContent(), /^Acceptance Test Novel/);
  assert.match(await page.locator('#bookSynopsis').textContent(), /browser acceptance test story/);
  assert.equal(await page.locator('#bookAuthor').textContent(), 'StoryForge Test');
  assert.equal(await page.locator('#bookGenres').textContent(), 'Fantasy · Mystery');
  assert.equal(await page.locator('#overviewEditionCount').textContent(), '1');
  assert.equal(await page.locator('#overviewChapterCount').textContent(), '1');

  await page.locator('#module06MainEdition').click();
  await page.locator('[data-module06-edition]').first().click();
  await page.locator('[data-module06-chapter]').first().click();
  await page.locator('#writeMode').click();
  await page.locator('#chapterEditor').fill('This is a browser acceptance chapter with eight words.');
  assert.equal(await page.locator('#wordCount').textContent(), '9 words');
  await page.locator('#module06WorkspaceBack').click();
  await page.locator('#module06BackEditions').click();
  await page.locator('#module06BackHome').click();
  await page.locator('#backBtn').click();
  await page.locator('#bookGrid [data-open]').first().click();
  assert.equal(await page.locator('#overviewWordCount').textContent(), '9');

  await page.locator('#module06EditBook').click();
  await page.locator('#storyGenresInput').fill('Fantasy, Mystery, fantasy, Romance');
  await page.getByRole('button', { name: 'Create story' }).click();
  assert.equal(await page.locator('#bookGenres').textContent(), 'Fantasy · Mystery · Romance');

  await page.locator('#module06Notes').click();
  await page.locator('#noteTitle').fill('Character inspiration');
  await page.locator('#noteLiked').fill('A strong character arc.');
  await page.locator('#addNoteBtn').click();
  assert.equal(await page.locator('#notesList article').count(), 1);
  await page.locator('#closeNotes').click();

  await page.locator('#module06Planner').click();
  await page.locator('#plannerTitle').fill('Review chapter one');
  await page.locator('#addPlannerBtn').click();
  assert.equal(await page.locator('#plannerList article').count(), 1);
  await page.locator('#plannerList [data-plan-status]').selectOption('completed');
  await page.locator('#closePlanner').click();

  await page.locator('#module06StoryBible').click();
  assert.equal(await page.locator('#sheetLabel').textContent(), 'Story Overview');
  await page.locator('#sheetText').fill('The protagonist is Vihaan.');
  assert.equal(await page.locator('#sheetText').inputValue(), 'The protagonist is Vihaan.');
  const saveButtonHandler = await page.locator('#saveSheet').evaluate(element => String(element.onclick));
  assert.notEqual(saveButtonHandler, 'null', 'Story Bible save action should be initialized.');
  await page.locator('#saveSheet').click();
  assert.equal(await page.locator('#overviewBibleCount').textContent(), '1 / 12', 'Saving a populated sheet should refresh the overview.');
  const savedBible = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')));
  assert.equal(savedBible.books[0].bible['Story Overview'], 'The protagonist is Vihaan.', 'Story Bible edits should persist before leaving the sheet.');
  await page.locator('#closeBible').click();

  await page.locator('#backBtn').click();
  await page.locator('#bookGrid [data-open]').first().click();
  assert.equal(await page.locator('#overviewNotesCount').textContent(), '1');
  assert.equal(await page.locator('#overviewPlannerCount').textContent(), '1 / 1');
  assert.equal(await page.locator('#overviewBibleCount').textContent(), '1 / 12');
  assert.equal(await page.locator('#overviewWordCount').textContent(), '9');

  await page.locator('#vihaanFab').click();
  assert.equal(await page.locator('#vihaanPanel').evaluate(element => element.classList.contains('open')), true);
  assert.match(await page.locator('#vihaanContext').textContent(), /Acceptance Test Novel/);

  assert.deepEqual(errors, [], 'The application should not throw browser-side JavaScript errors.');
  await context.close();

  const legacyContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await legacyContext.addInitScript(() => {
    localStorage.setItem('storyforge.library.v1', JSON.stringify({
      books: [{
        id: 'legacy-book',
        title: 'Legacy Genre Book',
        kind: 'standalone',
        genre: 'Historical Fantasy',
        chapters: [{ id: 'legacy-chapter', title: 'Original Chapter', text: 'Original chapter text remains here.' }]
      }, {
        id: 'empty-book',
        title: 'Empty Legacy Book',
        kind: 'standalone',
        chapters: []
      }]
    }));
  });
  const legacyPage = await legacyContext.newPage();
  legacyPage.setDefaultTimeout(10000);
  legacyPage.on('pageerror', error => errors.push(error.message));
  await legacyPage.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await legacyPage.getByRole('button', { name: 'Library' }).click();
  await legacyPage.locator('#bookGrid [data-open]').filter({ hasText: 'Legacy Genre Book' }).click();
  assert.equal(await legacyPage.locator('#bookGenres').textContent(), 'Historical Fantasy');
  await legacyPage.locator('#module06MainEdition').click();
  await legacyPage.locator('[data-module06-edition]').first().click();
  await legacyPage.locator('[data-module06-chapter]').first().click();
  await legacyPage.locator('#writeMode').click();
  assert.equal(await legacyPage.locator('#chapterTitle').textContent(), 'Original Chapter');
  assert.match(await legacyPage.locator('#chapterEditor').innerText(), /Original chapter text remains here/);
  assert.equal(await legacyPage.locator('#overviewWordCount').textContent(), '5');
  await legacyPage.locator('#backBtn').click();
  await legacyPage.locator('#bookGrid [data-open]').filter({ hasText: 'Empty Legacy Book' }).click();
  assert.equal(await legacyPage.locator('#overviewChapterCount').textContent(), '1');
  await legacyPage.locator('#module06MainEdition').click();
  await legacyPage.locator('[data-module06-edition]').first().click();
  await legacyPage.locator('[data-module06-chapter]').first().click();
  await legacyPage.locator('#writeMode').click();
  assert.equal(await legacyPage.locator('#chapterTitle').textContent(), 'Chapter 1');
  assert.deepEqual(errors, [], 'Legacy data should load without browser-side JavaScript errors.');
  await legacyContext.close();
} finally {
  await browser.close();
}

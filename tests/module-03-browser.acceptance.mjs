import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const errors = [];

const seedBooks = [
  {
    id: 'library-zulu',
    title: 'Zulu Project',
    author: 'Alice Writer',
    synopsis: 'A space adventure.',
    kind: 'standalone',
    status: 'priority-2',
    chapters: [{ id: 'chapter-zulu', title: 'Chapter 1', text: 'Zulu chapter text.' }]
  },
  {
    id: 'library-alpha',
    title: 'Alpha Story',
    author: 'Bob Writer',
    synopsis: 'A fantasy mystery.',
    kind: 'standalone',
    status: 'priority-1',
    chapters: [{ id: 'chapter-alpha', title: 'Chapter 1', text: 'Alpha chapter text.' }]
  },
  {
    id: 'library-idea',
    title: 'Idea Draft',
    author: 'Cara Writer',
    synopsis: 'A future idea.',
    kind: 'standalone',
    status: 'idea-stage',
    chapters: [{ id: 'chapter-idea', title: 'Chapter 1', text: '' }]
  },
  {
    id: 'library-finished',
    title: 'Mystery Book',
    author: 'Dana Writer',
    synopsis: 'A completed mystery.',
    kind: 'standalone',
    status: 'completed',
    chapters: [{ id: 'chapter-finished', title: 'Chapter 1', text: 'Finished text.' }]
  },
  {
    id: 'library-series',
    title: 'Dawn Cycle',
    author: 'E. Writer',
    synopsis: 'A connected series.',
    kind: 'series',
    status: 'priority-1',
    chapters: [{ id: 'chapter-series', title: 'Chapter 1', text: 'Series text.' }]
  }
];

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    acceptDownloads: true
  });
  await context.addInitScript(books => {
    localStorage.setItem('storyforge.library.v1', JSON.stringify({ books }));
  }, seedBooks);

  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());

  await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Library' }).click();

  // The default collection contains standalone books only.
  assert.equal(await page.locator('#bookGrid [data-open]').count(), 4);
  assert.equal(await page.locator('#libraryResultSummary').textContent(), '4 items');
  assert.deepEqual(
    await page.locator('#bookGrid [data-open]').allTextContents().then(items => items.map(item => item.trim().split('\n')[0])),
    ['Alpha Story', 'Zulu Project', 'Idea Draft', 'Mystery Book']
  );

  // Search matches title, author and synopsis.
  await page.locator('#librarySearch').fill('Alice Writer');
  assert.deepEqual(
    await page.locator('#bookGrid [data-open]').allTextContents().then(items => items.map(item => item.trim().split('\n')[0])),
    ['Zulu Project']
  );
  await page.locator('#librarySearch').fill('fantasy mystery');
  assert.equal(await page.locator('#bookGrid [data-open]').count(), 1);
  assert.match(await page.locator('#bookGrid [data-open]').first().textContent(), /Alpha Story/);
  await page.locator('#librarySearch').fill('not in the library');
  assert.match(await page.locator('#bookGrid').textContent(), /No matching stories/);

  // Status filter and both title sort directions operate on the active collection.
  await page.locator('#librarySearch').fill('');
  await page.locator('#libraryStatusFilter').selectOption('priority-2');
  assert.equal(await page.locator('#bookGrid [data-open]').count(), 1);
  assert.match(await page.locator('#bookGrid [data-open]').first().textContent(), /Zulu Project/);
  await page.locator('#libraryStatusFilter').selectOption('all');
  await page.locator('#librarySort').selectOption('title-ascending');
  assert.deepEqual(
    await page.locator('#bookGrid [data-open]').allTextContents().then(items => items.map(item => item.trim().split('\n')[0])),
    ['Alpha Story', 'Idea Draft', 'Mystery Book', 'Zulu Project']
  );
  await page.locator('#librarySort').selectOption('title-descending');
  assert.deepEqual(
    await page.locator('#bookGrid [data-open]').allTextContents().then(items => items.map(item => item.trim().split('\n')[0])),
    ['Zulu Project', 'Mystery Book', 'Idea Draft', 'Alpha Story']
  );
  await page.locator('#librarySort').selectOption('priority');

  // Series remain separate from standalone books.
  await page.locator('[data-kind="series"]').click();
  assert.equal(await page.locator('#libraryTitle').textContent(), 'Series');
  assert.equal(await page.locator('#bookGrid [data-open]').count(), 1);
  assert.match(await page.locator('#bookGrid [data-open]').first().textContent(), /Dawn Cycle/);
  await page.locator('[data-kind="standalone"]').click();

  // Both pointer and keyboard activation continue to open the selected book.
  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Zulu Project' }).click();
  assert.equal(await page.locator('#bookTitle').textContent(), 'Zulu Project');
  await page.locator('#backBtn').click();
  const alphaCard = page.locator('#bookGrid [data-open]').filter({ hasText: 'Alpha Story' });
  await alphaCard.focus();
  await alphaCard.press('Enter');
  assert.equal(await page.locator('#bookTitle').textContent(), 'Alpha Story');
  await page.locator('#backBtn').click();

  // Create and edit a story without disturbing existing records.
  await page.locator('#newBookBtn').click();
  await page.locator('#storyTitleInput').fill('Created Library Story');
  await page.locator('#storySynopsisInput').fill('Created through the browser acceptance test.');
  await page.locator('#storyAuthorInput').fill('Acceptance Author');
  await page.locator('#storyForm button[type="submit"]').click();
  assert.match(await page.locator('#bookTitle').textContent(), /^Created Library Story/);
  await page.locator('#backBtn').click();
  assert.equal(await page.locator('#bookGrid [data-open]').count(), 5);

  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Created Library Story' }).click();
  await page.locator('#module06BookDetails').click();
  await page.locator('#storyTitleInput').fill('Edited Library Story');
  await page.locator('#storyForm button[type="submit"]').click();
  assert.match(await page.locator('#bookTitle').textContent(), /^Edited Library Story/);
  await page.locator('#backBtn').click();
  assert.equal(await page.locator('#bookGrid [data-open]').filter({ hasText: 'Created Library Story' }).count(), 0);
  assert.equal(await page.locator('#bookGrid [data-open]').filter({ hasText: 'Edited Library Story' }).count(), 1);

  // Delete removes only the selected story.
  await page.locator('#bookGrid [data-open]').filter({ hasText: 'Edited Library Story' }).click();
  await page.locator('#module06DeleteBook').click();
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('storyforge.library.v1'));
    return !saved.books.some(book => book.title === 'Edited Library Story');
  });
  assert.equal(await page.locator('#bookGrid [data-open]').count(), 4);

  // Import a text document as a new story and retain its chapter text.
  await page.locator('#importBtn').click();
  await page.locator('#fileInput').setInputFiles({
    name: 'Imported Story.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Chapter One\nThe first imported chapter.\n\nChapter Two\nThe second imported chapter.')
  });
  await page.waitForFunction(() => document.querySelector('#bookTitle')?.textContent === 'Imported Story');
  const imported = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books.find(book => book.title === 'Imported Story'));
  assert.equal(imported.editions[0].chapters[0].title, 'Chapter One');
  assert.match(imported.editions[0].chapters[0].text, /The first imported chapter/);
  await page.locator('#backBtn').click();

  // Export a JSON backup, then import it to confirm round-trip compatibility and ID remapping.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#exportBtn').click()
  ]);
  assert.equal(download.suggestedFilename(), 'storyforge-backup.json');
  const backupPath = await download.path();
  assert.ok(backupPath, 'Backup export should create a downloadable file.');
  const backup = JSON.parse(await readFile(backupPath, 'utf8'));
  assert.equal(backup.format, 'storyforge-backup');
  assert.equal(backup.version, 2);
  assert.ok(backup.data.books.some(book => book.title === 'Imported Story'));

  const originalCount = backup.data.books.length;
  await page.locator('#importBtn').click();
  await page.locator('#fileInput').setInputFiles({
    name: 'storyforge-round-trip.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await page.waitForFunction(expected => {
    const saved = JSON.parse(localStorage.getItem('storyforge.library.v1'));
    return saved.books.length === expected;
  }, originalCount * 2);

  const finalBooks = await page.evaluate(() => JSON.parse(localStorage.getItem('storyforge.library.v1')).books);
  assert.equal(finalBooks.length, originalCount * 2);
  assert.equal(new Set(finalBooks.map(book => book.id)).size, finalBooks.length, 'Imported duplicate book IDs should be remapped.');
  for (const title of ['Alpha Story', 'Zulu Project', 'Idea Draft', 'Mystery Book', 'Imported Story']) {
    assert.ok(finalBooks.some(book => book.title === title), 'Existing or imported story should be preserved: ' + title);
  }

  assert.deepEqual(errors, [], 'Library interactions should not throw browser-side JavaScript errors.');
  await context.close();
} finally {
  await browser.close();
}

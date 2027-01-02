import { test, expect } from '@playwright/test';

async function createBook(page, title) {
  await page.getByRole('button', { name: /New book/ }).click();
  const form = page.locator('form[data-module-form="library-book"]');
  await form.locator('[name="title"]').fill(title);
  await form.locator('[name="author"]').fill('I. Khan');
  await form.getByRole('button', { name: 'Create book' }).click();
  await expect(page.getByRole('button', { name: 'Open ' + title })).toBeVisible();
  await page.getByRole('button', { name: 'Open ' + title }).click();
  await expect(page.locator('.page-heading h1')).toHaveText(title);
}

async function openStoryBible(page, title) {
  await page.getByRole('button', { name: 'Story Bible' }).click();
  await expect(page.getByRole('heading', { name: title + ' · Story Bible' })).toBeVisible();
}

async function createEntry(page, values) {
  await page.getByRole('button', { name: /New entry/ }).click();
  const form = page.locator('form[data-module-form="story-bible-entry"]');
  await form.locator('[name="section"]').selectOption(values.section);
  await form.locator('[name="title"]').fill(values.title);
  await form.locator('[name="description"]').fill(values.description ?? '');
  await form.locator('[name="structuredFields"]').fill(values.structuredFields ?? '');
  await form.locator('[name="tags"]').fill(values.tags ?? '');
  await form.locator('[name="canonStatus"]').selectOption(values.canonStatus ?? 'provisional');
  await form.locator('[name="relationships"]').fill(values.relationships ?? '');
  await form.locator('[name="references"]').fill(values.references ?? '');
  await form.locator('[name="evidence"]').fill(values.evidence ?? '');
  await form.getByRole('button', { name: 'Save entry' }).click();
  await expect(form).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#library');
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
});

test('creates, links, searches, edits and persists structured canon records', async ({ page }) => {
  await createBook(page, 'The Meridian Atlas');
  await openStoryBible(page, 'The Meridian Atlas');

  const sections = page.getByRole('navigation', { name: 'Story Bible sections' });
  await expect(sections.getByRole('button')).toHaveCount(13);
  await createEntry(page, {
    section: 'locations',
    title: 'Aster City',
    description: 'A coastal city built around the old observatory.',
    structuredFields: 'Region: Northern Reach\nClimate: Temperate coast',
    tags: 'capital\ncoastal',
    canonStatus: 'canon',
    references: 'Atlas of the North | https://example.com/atlas | Map source\nOriginal draft |  | From the original outline',
    evidence: 'The city is the capital | Confirmed by the royal charter, page 12.',
  });
  await expect(page.getByRole('heading', { name: 'Aster City' })).toBeVisible();

  await page.locator('[data-story-bible-entry]').filter({ has: page.getByRole('heading', { name: 'Aster City' }) })
    .getByRole('button', { name: 'Edit' }).click();
  const cityEdit = page.locator('form[data-module-form="story-bible-entry"]');
  await expect(cityEdit.locator('[name="references"]')).toHaveValue(
    'Atlas of the North | https://example.com/atlas | Map source\nOriginal draft |  | From the original outline',
  );
  await cityEdit.locator('[data-story-bible-action="cancel"]').click();

  await sections.getByRole('button', { name: /Characters/ }).click();
  await createEntry(page, {
    section: 'characters',
    title: 'Mira Khan',
    description: 'A cartographer who knows the hidden passages beneath the capital.',
    structuredFields: 'Age: 24\nRole: Cartographer\nFirst appearance: Chapter 3: The Crossing',
    tags: 'protagonist\nmapmaker',
    canonStatus: 'canon',
    relationships: 'lives in | Aster City',
    references: 'Character notebook | Story notes, page 4 | Original author reference',
    evidence: 'Mira is a cartographer | Confirmed in Chapter 3.',
  });

  const mira = page.locator('[data-story-bible-entry]').filter({ has: page.getByRole('heading', { name: 'Mira Khan' }) });
  await expect(mira.getByText('Cartographer', { exact: true })).toBeVisible();
  await expect(mira.getByText('protagonist')).toBeVisible();
  await expect(mira.getByText('lives in')).toBeVisible();
  await expect(mira.getByText('Aster City')).toBeVisible();
  await expect(mira.getByText('Character notebook')).toBeVisible();
  await expect(mira.getByText('Confirmed in Chapter 3.')).toBeVisible();

  const search = page.locator('form[data-module-form="story-bible-search"]');
  await search.locator('[name="query"]').fill('Cartographer');
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('heading', { name: 'Mira Khan' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Aster City' })).toHaveCount(0);

  const miraEntry = page.locator('[data-story-bible-entry]').filter({ has: page.getByRole('heading', { name: 'Mira Khan' }) });
  await miraEntry.getByRole('button', { name: 'Edit' }).click();
  const editForm = page.locator('form[data-module-form="story-bible-entry"]');
  await editForm.locator('[name="canonStatus"]').selectOption('disputed');
  await editForm.locator('[name="description"]').fill('A cartographer from the capital; disputed records say she was born elsewhere.');
  await editForm.getByRole('button', { name: 'Save entry' }).click();

  await expect(page.locator('.story-bible-canon--disputed')).toContainText('Disputed');
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'The Meridian Atlas · Story Bible' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mira Khan' })).toBeVisible();
  await expect(page.locator('.story-bible-canon--disputed')).toContainText('Disputed');

  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-story-bible-entry]').filter({ has: page.getByRole('heading', { name: 'Aster City' }) })
    .getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Aster City' })).toHaveCount(0);
  await expect(page.getByText('Aster City', { exact: true })).toHaveCount(0);
  const miraAfterDelete = page.locator('[data-story-bible-entry]').filter({
    has: page.getByRole('heading', { name: 'Mira Khan' }),
  });
  await expect(miraAfterDelete.getByText('lives in', { exact: true })).toHaveCount(0);

  const revisionHistory = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const revisions = await storage.repository('storyBibleRevisions').getAll();
    const result = {
      actions: revisions.map(item => item.action).sort(),
      manualSources: revisions.every(item => item.source === 'manual' || item.source === 'manual-delete-link-cleanup'),
      deletedBeforeSnapshot: revisions.find(item => item.action === 'deleted')?.beforeSnapshot?.title,
      linkCleanupSnapshot: revisions.find(item => item.source === 'manual-delete-link-cleanup')?.beforeSnapshot?.title,
    };
    await storage.close();
    return result;
  });
  expect(revisionHistory.actions).toEqual(['created', 'created', 'deleted', 'updated', 'updated']);
  expect(revisionHistory.manualSources).toBe(true);
  expect(revisionHistory.deletedBeforeSnapshot).toBe('Aster City');
  expect(revisionHistory.linkCleanupSnapshot).toBe('Mira Khan');
});


test('Vihaan proposes evidence-linked canon changes for author review and supports reject and revert', async ({ page }) => {
  await createBook(page, 'Author Controlled Canon');
  const setup = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const bookId = await storage.getMetadata('library.activeBookId');
    const editionId = await storage.getMetadata('editions.active:' + bookId);
    await storage.repository('storyBible').put({
      id: 'maintenance-city',
      bookId,
      section: 'locations',
      title: 'Aster City',
      description: 'The gates normally open at dawn.',
      structuredFields: {},
      tags: ['capital'],
      canonStatus: 'canon',
      relationships: [],
      references: [],
      evidence: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    await storage.repository('chapters').put({
      id: 'maintenance-chapter',
      bookId,
      editionId,
      title: 'The Eastern Gate',
      content: 'Mira arrived at Aster City before sunrise. The eastern gate was already sealed.',
      wordCount: 14,
      order: 1,
      createdAt: new Date().toISOString(),
      updatedAt: '2027-01-02T10:00:00.000Z',
    });
    const { bootstrap } = await import('/src/app/bootstrap.js?v=20270102-module10-writing-activity-1');
    const runtime = bootstrap(document.querySelector('#app'));
    await runtime.apiKeys.save('openrouter', 'module09-browser-test-key');
    await runtime.ai.models.setSelection({ provider: 'openrouter', modelId: 'openai/test-model' });
    await runtime.storyBibleMaintenance.refresh();
    await storage.close();
    return { bookId, editionId };
  });
  const modelResponse = {
    id: 'module09-test-completion',
    model: 'openai/test-model',
    choices: [{
      message: {
        role: 'assistant',
        content: JSON.stringify({
          summary: 'A new character may appear, and the eastern gate status may conflict with existing canon.',
          proposals: [
            {
              kind: 'new-entry',
              title: 'Mira Khan',
              claim: 'Mira arrives at Aster City before sunrise.',
              summary: 'A possible new character entry, extracted from the chapter.',
              confidence: 0.95,
              section: 'characters',
              canonComparison: 'No matching character is currently recorded.',
              evidence: [{
                quote: 'Mira arrived at Aster City before sunrise.',
                explanation: 'The chapter directly identifies Mira and records her arrival.',
              }],
              proposedChange: {
                section: 'characters',
                title: 'Mira Khan',
                description: 'A person who arrives in Aster City before sunrise.',
                structuredFields: { 'First appearance': 'The Eastern Gate' },
                tags: ['new character'],
                relationships: [],
              },
            },
            {
              kind: 'contradiction',
              targetEntryId: 'maintenance-city',
              title: 'Eastern gate status',
              claim: 'The eastern gate is sealed before sunrise.',
              summary: 'This may conflict with the normal opening time recorded for Aster City.',
              confidence: 0.82,
              section: 'locations',
              canonComparison: 'Canon says the gates normally open at dawn.',
              evidence: [{
                quote: 'The eastern gate was already sealed.',
                explanation: 'This chapter describes a different gate state.',
              }],
              proposedChange: null,
            },
          ],
        }),
      },
      finish_reason: 'stop',
    }],
    usage: { prompt_tokens: 150, completion_tokens: 150, total_tokens: 300 },
  };
  await page.route('https://openrouter.ai/api/v1/chat/completions', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(modelResponse),
  }));

  await openStoryBible(page, 'Author Controlled Canon');
  await expect(page.getByRole('button', { name: 'Open maintenance' })).toBeVisible();
  await page.getByRole('button', { name: 'Open maintenance' }).click();
  await expect(page.getByRole('heading', { name: 'Author Controlled Canon · Canon review' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Analyse with Vihaan' })).toBeEnabled();

  await page.locator('form[data-module-form="maintenance-analyze"]').getByRole('button', { name: 'Analyse with Vihaan' }).click();
  await expect(page.getByRole('heading', { name: 'Mira Khan' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Mira arrived at Aster City before sunrise.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Eastern gate status' })).toBeVisible();

  const beforeApproval = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const entries = await storage.repository('storyBible').getAll();
    const proposals = await storage.repository('storyBibleProposals').getAll();
    await storage.close();
    return {
      miraExists: entries.some(item => item.title === 'Mira Khan'),
      cityDescription: entries.find(item => item.id === 'maintenance-city')?.description,
      pending: proposals.filter(item => item.status === 'pending').length,
      linkedEvidence: proposals.every(item => item.evidence?.length > 0 && item.evidence[0].chapterId === 'maintenance-chapter'),
    };
  });
  expect(beforeApproval).toEqual({
    miraExists: false,
    cityDescription: 'The gates normally open at dawn.',
    pending: 2,
    linkedEvidence: true,
  });

  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Approve canon change' }).click();
  await expect(page.getByText(/Approved\. The Story Bible change and its revision were saved/)).toBeVisible();

  await page.locator('.maintenance-reviewed > summary').click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Confirm finding' }).click();
  await expect(page.getByText(/Finding confirmed\. No Story Bible canon was changed/)).toBeVisible();

  const approvedState = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const entries = await storage.repository('storyBible').getAll();
    const proposals = await storage.repository('storyBibleProposals').getAll();
    const revisions = await storage.repository('storyBibleRevisions').getAll();
    const mira = entries.find(item => item.title === 'Mira Khan');
    const result = {
      miraStatus: mira?.canonStatus,
      cityDescription: entries.find(item => item.id === 'maintenance-city')?.description,
      approved: proposals.filter(item => item.status === 'approved').length,
      revisions: revisions.length,
      sourceChapterId: revisions.find(item => item.action === 'created')?.sourceChapterId,
    };
    await storage.close();
    return result;
  });
  expect(approvedState).toEqual({
    miraStatus: 'provisional',
    cityDescription: 'The gates normally open at dawn.',
    approved: 2,
    revisions: 1,
    sourceChapterId: 'maintenance-chapter',
  });

  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Revert' }).click();
  await expect(page.getByText(/Canon change reverted/)).toBeVisible();

  const revertedState = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const entries = await storage.repository('storyBible').getAll();
    const revisions = await storage.repository('storyBibleRevisions').getAll();
    const result = {
      miraExists: entries.some(item => item.title === 'Mira Khan'),
      revisionActions: revisions.map(item => item.action).sort(),
      linkedBookId: entries.find(item => item.id === 'maintenance-city')?.bookId,
    };
    await storage.close();
    return result;
  });
  expect(revertedState).toEqual({
    miraExists: false,
    revisionActions: ['created', 'reverted'],
    linkedBookId: setup.bookId,
  });
});

test('creates records in and filters each of the 12 Story Bible sections', async ({ page }) => {
  await createBook(page, 'Twelve Section Test');
  await openStoryBible(page, 'Twelve Section Test');

  const sections = [
    ['characters', 'Characters', 'Section Character'],
    ['locations', 'Locations & Geography', 'Section Location'],
    ['organisations', 'Organisations & Factions', 'Section Organisation'],
    ['worldbuilding', 'Worldbuilding & Cultures', 'Section Culture'],
    ['systems', 'Rules, Powers & Systems', 'Section System'],
    ['timeline', 'Timeline & History', 'Section Timeline'],
    ['relationships', 'Relationships', 'Section Relationship'],
    ['items', 'Objects & Items', 'Section Item'],
    ['events', 'Story Events & Plot', 'Section Event'],
    ['terminology', 'Terminology & Naming', 'Section Terminology'],
    ['themes', 'Themes & Narrative', 'Section Theme'],
    ['canon-reference', 'Additional Canon & References', 'Section Reference'],
  ];

  for (const [sectionId, , title] of sections) {
    await page.getByRole('button', { name: /New entry/ }).click();
    const form = page.locator('form[data-module-form="story-bible-entry"]');
    await form.locator('[name="section"]').selectOption(sectionId);
    await form.locator('[name="title"]').fill(title);
    await form.locator('[name="canonStatus"]').selectOption('canon');
    await form.getByRole('button', { name: 'Save entry' }).click();
    await expect(form).toHaveCount(0);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
  }

  const navigation = page.getByRole('navigation', { name: 'Story Bible sections' });
  await expect(navigation.getByRole('button')).toHaveCount(13);

  for (const [sectionId, sectionTitle, entryTitle] of sections) {
    await navigation.locator('button[data-story-bible-action="section"][data-section="' + sectionId + '"]').click();
    await expect(page.locator('.story-bible-workspace__heading h2')).toHaveText(sectionTitle);
    await expect(page.locator('[data-story-bible-entry]')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: entryTitle })).toBeVisible();
  }
});

test('keeps Story Bible canon shared when the active edition changes', async ({ page }) => {
  await createBook(page, 'Edition Shared Story');
  await openStoryBible(page, 'Edition Shared Story');
  await createEntry(page, {
    section: 'systems',
    title: 'Echo Binding',
    description: 'A rule that applies to every edition of this story.',
    canonStatus: 'canon',
  });

  const editionChange = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const bookId = await storage.getMetadata('library.activeBookId');
    const nextEditionId = 'story-bible-alternate-edition';
    await storage.repository('editions').put({
      id: nextEditionId,
      bookId,
      title: 'Alternate Edition',
    });
    await storage.setMetadata('editions.active:' + bookId, nextEditionId);
    await storage.close();
    return { bookId, nextEditionId };
  });

  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'Edition Shared Story · Story Bible' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Echo Binding' })).toBeVisible();

  const persisted = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const bookId = await storage.getMetadata('library.activeBookId');
    const editionId = await storage.getMetadata('editions.active:' + bookId);
    const entry = (await storage.repository('storyBible').getAll()).find(record => record.title === 'Echo Binding');
    await storage.close();
    return { bookId, editionId, entryBookId: entry?.bookId };
  });
  expect(persisted).toEqual({
    bookId: editionChange.bookId,
    editionId: editionChange.nextEditionId,
    entryBookId: editionChange.bookId,
  });
});


test('refreshes Module 09 chapter selection after switching editions without reloading', async ({ page }) => {
  await createBook(page, 'Maintenance Edition Refresh');
  const first = await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const bookId = await storage.getMetadata('library.activeBookId');
    const editionId = await storage.getMetadata('editions.active:' + bookId);
    await storage.repository('chapters').put({
      id: 'maintenance-first-edition-chapter', bookId, editionId,
      title: 'First Edition Chapter', content: 'The first edition manuscript.',
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    await storage.close();
    return { bookId, editionId };
  });
  await openStoryBible(page, 'Maintenance Edition Refresh');
  await page.getByRole('button', { name: 'Open maintenance' }).click();
  const selector = page.locator('form[data-module-form="maintenance-analyze"] select[name="chapterId"]');
  await expect(selector.locator('option')).toHaveCount(1);
  await expect(selector.locator('option').first()).toHaveText('First Edition Chapter');

  await page.getByRole('button', { name: 'Go back' }).click();
  await page.getByRole('button', { name: 'Go back' }).click();
  await page.getByRole('button', { name: 'Editions' }).click();
  await page.getByRole('button', { name: '＋ New edition' }).click();
  const form = page.locator('form[data-module-form="edition-editor"]');
  await form.locator('[name="title"]').fill('Alternate Maintenance Edition');
  await form.locator('[name="language"]').fill('English');
  await form.getByRole('button', { name: 'Create edition' }).click();
  await expect(page.locator('.edition-current-panel').getByRole('heading', { name: 'Alternate Maintenance Edition' })).toBeVisible();

  const secondEditionId = await page.evaluate(async bookId => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    const edition = (await storage.repository('editions').getAll()).find(item => item.bookId === bookId && item.title === 'Alternate Maintenance Edition');
    await storage.repository('chapters').put({
      id: 'maintenance-alternate-edition-chapter', bookId, editionId: edition.id,
      title: 'Alternate Edition Chapter', content: 'The alternate edition manuscript.',
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    await storage.close();
    return edition.id;
  }, first.bookId);
  expect(secondEditionId).not.toBe(first.editionId);

  await page.getByRole('button', { name: 'Go back' }).click();
  await page.getByRole('button', { name: 'Story Bible' }).click();
  await page.getByRole('button', { name: 'Open maintenance' }).click();
  await expect(page.getByRole('heading', { name: 'Maintenance Edition Refresh · Canon review' })).toBeVisible();
  await expect(selector.locator('option')).toHaveCount(1);
  await expect(selector.locator('option').first()).toHaveText('Alternate Edition Chapter');
  await expect(selector).toHaveValue('maintenance-alternate-edition-chapter');
});

test('keeps Story Bible records isolated by book', async ({ page }) => {
  await createBook(page, 'Universe One');
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
  await page.evaluate(async () => {
    const { createStorageService } = await import('/src/storage/index.js');
    const storage = createStorageService();
    await storage.repository('books').put({
      id: 'story-bible-universe-two',
      title: 'Universe Two',
      author: 'I. Khan',
    });
    await storage.close();
  });
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-app-status', 'ready');
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Universe One' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Universe Two' })).toBeVisible();
  await page.getByRole('button', { name: 'Open Universe One' }).click();
  await openStoryBible(page, 'Universe One');
  await createEntry(page, { section: 'themes', title: 'Memory is a currency', canonStatus: 'canon' });
  await expect(page.getByRole('heading', { name: 'Memory is a currency' })).toBeVisible();

  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Universe One');
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { name: 'Your library.' })).toBeVisible();
  await page.getByRole('button', { name: 'Open Universe Two' }).click();
  await openStoryBible(page, 'Universe Two');
  await expect(page.getByRole('heading', { name: 'Memory is a currency' })).toHaveCount(0);
  await expect(page.getByText('Nothing has been added here yet.')).toBeVisible();
});

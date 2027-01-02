import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createStoryBibleMaintenanceModule,
  parseMaintenanceAnalysis,
} from '../../src/modules/story-bible/story-bible-maintenance-module.js';
import { getChapterContextText } from '../../src/modules/writing/writing-module.js';

const book = { id: 'book-1', title: 'The Meridian Atlas' };
const chapter = {
  id: 'chapter-1',
  bookId: book.id,
  editionId: 'edition-1',
  title: 'The Eastern Gate',
  content: 'Mira arrived at Aster City before sunrise. The eastern gate was already sealed.',
  updatedAt: '2027-01-02T10:00:00.000Z',
  order: 1,
};
const city = {
  id: 'city-1',
  bookId: book.id,
  section: 'locations',
  title: 'Aster City',
  description: 'The gates normally open at dawn.',
  structuredFields: { Region: 'Northern Reach' },
  tags: ['capital'],
  canonStatus: 'canon',
  relationships: [],
  references: [],
  evidence: [],
  createdAt: '2027-01-01T00:00:00.000Z',
  updatedAt: '2027-01-01T00:00:00.000Z',
};

const analysis = {
  summary: 'The chapter introduces Mira and gives a potentially conflicting detail about the eastern gate.',
  proposals: [
    {
      kind: 'new-entry',
      title: 'Mira Khan',
      claim: 'Mira arrives in Aster City before sunrise.',
      summary: 'A possible new character entry for the person who arrives in the city.',
      confidence: 0.94,
      section: 'characters',
      canonComparison: 'No character entry with this identity exists yet.',
      evidence: [{
        quote: 'Mira arrived at Aster City before sunrise.',
        explanation: 'The chapter directly names Mira and describes her arrival.',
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
      title: 'Eastern gate status',
      claim: 'The eastern gate is sealed before sunrise.',
      summary: 'This may conflict with the existing description that the gates normally open at dawn.',
      confidence: 0.81,
      section: 'locations',
      targetEntryId: 'city-1',
      canonComparison: 'Existing canon says the gates normally open at dawn; this chapter says the eastern gate was sealed.',
      evidence: [{
        quote: 'The eastern gate was already sealed.',
        explanation: 'This statement may conflict with the expected gate schedule.',
      }],
      proposedChange: null,
    },
  ],
};

function createHarness({ vihaanResponse = analysis, entries = [structuredClone(city)], chapterRecord = structuredClone(chapter) } = {}) {
  const data = {
    chapters: new Map([[chapterRecord.id, structuredClone(chapterRecord)]]),
    storyBible: new Map(entries.map(record => [record.id, structuredClone(record)])),
    storyBibleProposals: new Map(),
    storyBibleRevisions: new Map(),
  };
  const repositories = Object.fromEntries(Object.entries(data).map(([name, records]) => [name, {
    get: async id => structuredClone(records.get(id) ?? null),
    getAll: async () => [...records.values()].map(record => structuredClone(record)),
    put: async record => { records.set(record.id, structuredClone(record)); },
    delete: async id => records.delete(id),
  }]));
  const batchCalls = [];
  let batchWriteFailure = null;
  const storage = {
    repository(name) {
      if (!repositories[name]) throw new TypeError('Unexpected repository ' + name);
      return repositories[name];
    },
    async batchWrite({ puts = [], deletes = [] } = {}) {
      if (batchWriteFailure) throw batchWriteFailure;
      // Validate all operations before modifying the in-memory stores to model
      // the all-or-nothing semantics of the IndexedDB batch transaction.
      const seen = new Set();
      for (const item of puts) {
        if (!data[item.storeName]) throw new TypeError('Unknown store: ' + item.storeName);
        if (!item.record?.id || !item.record.bookId) throw new TypeError('Invalid test record.');
        const key = item.storeName + ':' + item.record.id;
        if (seen.has(key)) throw new TypeError('Duplicate batch key.');
        seen.add(key);
      }
      for (const item of deletes) {
        if (!data[item.storeName]) throw new TypeError('Unknown store: ' + item.storeName);
        const key = item.storeName + ':' + item.id;
        if (seen.has(key)) throw new TypeError('Duplicate batch key.');
        seen.add(key);
      }
      batchCalls.push({ puts: structuredClone(puts), deletes: structuredClone(deletes) });
      for (const item of puts) data[item.storeName].set(item.record.id, structuredClone(item.record));
      for (const item of deletes) data[item.storeName].delete(item.id);
      return true;
    },
  };
  let activeBookId = book.id;
  let activeEditionId = chapterRecord.editionId;
  const subscribers = new Set();
  let activeRoute = 'story-bible-maintenance';
  const appStateSubscribers = new Set();
  const appState = {
    getSnapshot: () => ({ route: activeRoute }),
    subscribe(callback) { appStateSubscribers.add(callback); return () => appStateSubscribers.delete(callback); },
  };
  const library = {
    state: { books: [book] },
    getActiveBookId: () => activeBookId,
    getActiveBook: async () => activeBookId === book.id ? structuredClone(book) : null,
    subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
  };
  const editionManagement = { getActiveEditionId: () => activeEditionId };
  const writing = { state: { activeChapterId: chapterRecord.id, activeChapter: chapterRecord } };
  const calls = [];
  const vihaan = {
    async assist(input) {
      calls.push(input);
      return { content: typeof vihaanResponse === 'string' ? vihaanResponse : JSON.stringify(vihaanResponse) };
    },
  };
  const module = createStoryBibleMaintenanceModule({
    storage, library, editionManagement, writing, appState, vihaan,
    cryptoRef: { randomUUID: (() => { let id = 0; return () => 'generated-' + (++id); })() },
  });
  return {
    module, storage, data, batchCalls, calls,
    setBook(value) { activeBookId = value; },
    setEdition(value) { activeEditionId = value; },
    setRoute(value) { activeRoute = value; for (const listener of appStateSubscribers) listener(); },
    setBatchWriteFailure(error) { batchWriteFailure = error; },
    async updateChapter(record) { data.chapters.set(record.id, structuredClone(record)); },
    async updateEntry(record) { data.storyBible.set(record.id, structuredClone(record)); },
  };
}

test('uses the same canonical HTML-to-text normalization for evidence and AI context', () => {
  const formattedChapter = { ...chapter, content: 'dark<strong>ness</strong> fell across the valley.' };
  const contextText = getChapterContextText(formattedChapter);
  assert.equal(contextText, 'darkness fell across the valley.');
  const parsed = parseMaintenanceAnalysis(JSON.stringify({
    summary: 'A formatted manuscript excerpt.',
    proposals: [{ ...analysis.proposals[0], evidence: [{ quote: contextText, explanation: 'Copied from normalized chapter context.' }] }],
  }), { chapter: formattedChapter, entries: [city], bookId: book.id });
  assert.equal(parsed.proposals.length, 1);
  assert.equal(parsed.proposals[0].evidence[0].quote, contextText);
});

test('contradictions and continuity findings cannot carry canon-change payloads', () => {
  const findings = ['contradiction', 'continuity-error'].map(kind => ({
    ...analysis.proposals[1],
    kind,
    proposedChange: {
      section: 'locations',
      title: 'Aster City',
      description: 'The eastern gate is permanently closed.',
      structuredFields: { Gate: 'Closed' },
      tags: ['updated'],
      relationships: [],
    },
  }));
  const parsed = parseMaintenanceAnalysis(JSON.stringify({ summary: 'Invalid finding payloads.', proposals: findings }), {
    chapter, entries: [city], bookId: book.id,
  });
  assert.equal(parsed.proposals.length, 0);
  assert.equal(parsed.discarded.length, 2);
  assert.ok(parsed.discarded.every(item => /cannot include a canon-change payload/i.test(item.reason)));
});

test('requires exact manuscript excerpts and discards fabricated or missing evidence', () => {
  const parsed = parseMaintenanceAnalysis(JSON.stringify({
    summary: 'One quote is valid and one is fabricated.',
    proposals: [
      analysis.proposals[0],
      {
        ...analysis.proposals[1],
        evidence: [{ quote: 'The eastern gate was wide open.', explanation: 'Invented evidence.' }],
      },
      {
        ...analysis.proposals[1],
        title: 'Missing evidence',
        evidence: [],
      },
    ],
  }), { chapter, entries: [city], bookId: book.id });

  assert.equal(parsed.proposals.length, 1);
  assert.equal(parsed.discarded.length, 2);
  assert.equal(parsed.proposals[0].evidence[0].quote, 'Mira arrived at Aster City before sunrise.');
  assert.equal(parsed.proposals[0].evidence[0].chapterId, chapter.id);
  assert.equal(parsed.proposals[0].evidence[0].startOffset, 0);
});

test('analysis creates traceable pending proposals without changing canon', async () => {
  const harness = createHarness();
  await harness.module.initialize();
  const result = await harness.module.analyzeChapter(chapter.id);

  assert.equal(result.proposals.length, 2);
  assert.equal(harness.calls.length, 1);
  assert.equal(harness.calls[0].template, 'story-bible-maintenance');
  assert.equal(harness.calls[0].chapterId, chapter.id);
  assert.equal(harness.calls[0].maxBibleEntries, 80);
  assert.equal(harness.data.storyBible.size, 1);
  assert.equal(harness.data.storyBible.get(city.id).description, city.description);

  const stored = await harness.module.state.proposals;
  assert.equal(stored.length, 2);
  assert.ok(stored.every(proposal => proposal.status === 'pending'));
  assert.equal(stored[0].sourceChapterId, chapter.id);
  assert.equal(stored[0].sourceEditionId, chapter.editionId);
  assert.ok(stored[0].sourceTextHash);
  assert.ok(stored[0].evidence[0].quote);
  assert.equal((await harness.module.state).revisions.length, 0);
  harness.module.destroy();
});

test('a failed proposal batch leaves no partial analysis records in the review queue', async () => {
  const harness = createHarness();
  await harness.module.initialize();
  harness.setBatchWriteFailure(new Error('simulated batch failure'));
  await assert.rejects(() => harness.module.analyzeChapter(chapter.id), /simulated batch failure/);
  assert.equal(harness.data.storyBibleProposals.size, 0);
  assert.equal(harness.data.storyBible.size, 1);
  assert.equal(harness.batchCalls.length, 0);
  harness.module.destroy();
});

test('refreshes the chapter list when Module 05 changes the active edition', async () => {
  const harness = createHarness();
  const alternateChapter = { ...chapter, id: 'chapter-alternate', editionId: 'edition-2', title: 'Alternate edition chapter', content: 'This chapter belongs to the alternate edition.' };
  harness.data.chapters.set(alternateChapter.id, structuredClone(alternateChapter));
  await harness.module.initialize();
  assert.deepEqual(harness.module.state.chapters.map(item => item.id), [chapter.id]);
  harness.setEdition('edition-2');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(harness.module.state.chapters.map(item => item.id), ['chapter-alternate']);
  harness.module.destroy();
});

test('refreshes active-edition chapters when returning to the maintenance route', async () => {
  const harness = createHarness();
  await harness.module.initialize();
  const added = { ...chapter, id: 'chapter-created-later', editionId: 'edition-2', title: 'Chapter created later' };
  harness.data.chapters.set(added.id, structuredClone(added));
  harness.setEdition('edition-2');
  harness.setRoute('story-bible');
  harness.setRoute('story-bible-maintenance');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(harness.module.state.chapters.map(item => item.id), [added.id]);
  harness.module.destroy();
});

test('author approval creates a provisional canon entry and an evidence-linked revision; revert is recorded', async () => {
  const harness = createHarness();
  await harness.module.initialize();
  const result = await harness.module.analyzeChapter(chapter.id);
  const newEntryProposal = result.proposals.find(proposal => proposal.kind === 'new-entry');

  await assert.rejects(() => harness.module.approveProposal(newEntryProposal.id), /Explicit author confirmation/);
  assert.equal(harness.data.storyBible.size, 1);
  const approved = await harness.module.approveProposal(newEntryProposal.id, { confirmedByAuthor: true });
  assert.equal(approved.proposal.status, 'approved');
  assert.equal(approved.record.title, 'Mira Khan');
  assert.equal(approved.record.canonStatus, 'provisional');
  assert.equal(approved.revision.action, 'created');
  assert.equal(approved.revision.source, 'vihaan-author-approved');
  assert.equal(approved.revision.evidence[0].quote, 'Mira arrived at Aster City before sunrise.');
  assert.equal(harness.data.storyBible.has(approved.record.id), true);
  assert.equal(harness.data.storyBibleRevisions.size, 1);
  assert.equal(harness.data.storyBibleProposals.get(newEntryProposal.id).status, 'approved');
  assert.equal(harness.batchCalls.at(-1).puts.length, 3);

  await assert.rejects(() => harness.module.revertRevision(approved.revision.id), /Explicit author confirmation/);
  const reverted = await harness.module.revertRevision(approved.revision.id, { confirmedByAuthor: true });
  assert.equal(reverted.action, 'reverted');
  assert.equal(reverted.revertsRevisionId, approved.revision.id);
  assert.equal(harness.data.storyBible.has(approved.record.id), false);
  assert.equal(harness.data.storyBibleRevisions.size, 2);

  await assert.rejects(() => harness.module.revertRevision(approved.revision.id, { confirmedByAuthor: true }), /already been reverted/i);
  harness.module.destroy();
});

test('rejecting a suggestion keeps existing canon unchanged', async () => {
  const harness = createHarness();
  await harness.module.initialize();
  const result = await harness.module.analyzeChapter(chapter.id);
  const contradiction = result.proposals.find(proposal => proposal.kind === 'contradiction');
  const before = structuredClone(harness.data.storyBible.get(city.id));

  const rejected = await harness.module.rejectProposal(contradiction.id, 'Intentional mystery; keep open.');
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.rejectionNote, 'Intentional mystery; keep open.');
  assert.deepEqual(harness.data.storyBible.get(city.id), before);
  assert.equal(harness.data.storyBibleRevisions.size, 0);
  harness.module.destroy();
});

test('approval is blocked and proposal marked stale when manuscript changes after analysis', async () => {
  const harness = createHarness();
  await harness.module.initialize();
  const result = await harness.module.analyzeChapter(chapter.id);
  const proposal = result.proposals.find(item => item.kind === 'new-entry');
  await harness.updateChapter({ ...chapter, content: chapter.content + ' A new sentence.', updatedAt: '2027-01-02T11:00:00.000Z' });

  await assert.rejects(() => harness.module.approveProposal(proposal.id, { confirmedByAuthor: true }), /manuscript changed/i);
  assert.equal(harness.data.storyBible.size, 1);
  assert.equal(harness.data.storyBibleProposals.get(proposal.id).status, 'stale');
  assert.equal(harness.data.storyBibleRevisions.size, 0);
  harness.module.destroy();
});

test('approval is blocked and proposal marked stale when target canon changes after analysis', async () => {
  const harness = createHarness();
  await harness.module.initialize();
  const result = await harness.module.analyzeChapter(chapter.id);
  const proposal = result.proposals.find(item => item.kind === 'contradiction');
  await harness.updateEntry({ ...city, description: 'The eastern gate is permanently closed.' });

  await assert.rejects(() => harness.module.approveProposal(proposal.id, { confirmedByAuthor: true }), /target canon record changed/i);
  assert.equal(harness.data.storyBible.size, 1);
  assert.equal(harness.data.storyBibleProposals.get(proposal.id).status, 'stale');
  assert.equal(harness.data.storyBibleRevisions.size, 0);
  harness.module.destroy();
});

test('analysis fails closed when the selected chapter is not in the active book and edition', async () => {
  const harness = createHarness();
  await harness.module.initialize();
  harness.setEdition('edition-two');
  await assert.rejects(() => harness.module.analyzeChapter(chapter.id), /active book and edition/i);
  assert.equal(harness.data.storyBible.size, 1);
  assert.equal(harness.data.storyBibleProposals.size, 0);
  harness.module.destroy();
});

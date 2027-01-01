import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORY_BIBLE_SECTIONS,
  STORY_BIBLE_CANON_STATUSES,
  getStoryBibleSection,
  getStoryBibleSectionCount,
  parseEvidence,
  parseReferences,
  parseRelationshipLines,
  parseStructuredFields,
  parseTags,
  validateStoryBibleDraft,
} from '../../src/modules/story-bible/story-bible-module.js';

test('defines the complete 12-section Story Bible foundation', () => {
  assert.equal(STORY_BIBLE_SECTIONS.length, 12);
  assert.deepEqual(STORY_BIBLE_SECTIONS.map(section => section.id), [
    'characters',
    'locations',
    'organisations',
    'worldbuilding',
    'systems',
    'timeline',
    'relationships',
    'items',
    'events',
    'terminology',
    'themes',
    'canon-reference',
  ]);
});

test('offers explicit canon states for certainty and continuity', () => {
  assert.deepEqual(STORY_BIBLE_CANON_STATUSES.map(status => status.id), [
    'canon', 'provisional', 'disputed', 'alternate', 'non-canon', 'deprecated',
  ]);
});

test('parses structured fields without truncating values containing colons', () => {
  assert.deepEqual(parseStructuredFields('Age: 24\nFirst appearance: Chapter 3: The Crossing'), {
    Age: '24',
    'First appearance': 'Chapter 3: The Crossing',
  });
  assert.throws(() => parseStructuredFields('Missing separator'), /must use/);
  assert.throws(() => parseStructuredFields('Age: 24\nage: 25'), /duplicated/i);
});

test('normalises tags and prevents duplicates and oversized lists', () => {
  assert.deepEqual(parseTags('protagonist\nroyal family\nprotagonist'), ['protagonist', 'royal family']);
  assert.deepEqual(parseTags('fantasy, mystery, romance'), ['fantasy', 'mystery', 'romance']);
  assert.throws(() => parseTags(Array.from({ length: 41 }, (_, index) => 'tag-' + index).join('\n')), /up to 40/);
});

test('parses references and evidence into durable structured records', () => {
  assert.deepEqual(parseReferences('Atlas of the North | https://example.com/atlas | Map source'), [
    { label: 'Atlas of the North', locator: 'https://example.com/atlas', note: 'Map source' },
  ]);
  assert.deepEqual(parseReferences('Original draft |  | Source note | extra context'), [
    { label: 'Original draft', locator: '', note: 'Source note | extra context' },
  ]);
  assert.deepEqual(parseEvidence('The city is the capital | Confirmed by the royal charter, page 12.'), [
    { claim: 'The city is the capital', evidence: 'Confirmed by the royal charter, page 12.' },
  ]);
  assert.throws(() => parseEvidence('Claim without support'), /must use/);
});

test('resolves relationships by exact in-book title and rejects missing, ambiguous and self links', () => {
  const records = [
    { id: 'entry-city', bookId: 'book-1', title: 'Aster City' },
    { id: 'entry-guild', bookId: 'book-1', title: 'Meridian Guild' },
    { id: 'other-city', bookId: 'book-2', title: 'Other City' },
  ];
  assert.deepEqual(parseRelationshipLines('lives in | Aster City\nmember of | Meridian Guild', records, 'entry-person', 'book-1'), [
    { targetId: 'entry-city', type: 'lives in' },
    { targetId: 'entry-guild', type: 'member of' },
  ]);
  assert.throws(() => parseRelationshipLines('located in | Other City', records, null, 'book-1'), /not found in this book/);
  assert.throws(() => parseRelationshipLines('related to | Unknown City', records, null, 'book-1'), /not found/);
  assert.throws(() => parseRelationshipLines('related to | Aster City', [
    ...records,
    { id: 'duplicate-city', bookId: 'book-1', title: 'Aster City' },
  ]), /More than one entry/);
  assert.throws(() => parseRelationshipLines('related to | Mira', [
    { id: 'entry-person', title: 'Mira' },
  ], 'entry-person', 'book-1'), /not found/);
});

test('validates all canonical entry fields and rejects relationships outside the current book', () => {
  const records = [
    { id: 'entry-city', bookId: 'book-1', title: 'Aster City' },
    { id: 'other-book', bookId: 'book-2', title: 'Elsewhere' },
  ];
  const draft = validateStoryBibleDraft({
    section: 'characters',
    title: 'Mira Khan',
    description: 'A cartographer from Aster City.',
    structuredFields: { Age: '24', Role: 'Cartographer' },
    tags: ['protagonist', 'mapmaker'],
    canonStatus: 'canon',
    relationships: [{ targetId: 'entry-city', type: 'lives in' }],
    references: [{ label: 'City Gazette', locator: 'https://example.com', note: 'City profile' }],
    evidence: [{ claim: 'Mira is a cartographer', evidence: 'Confirmed in Chapter 3.' }],
  }, records, { bookId: 'book-1', currentId: 'entry-mira' });

  assert.equal(draft.title, 'Mira Khan');
  assert.equal(draft.section, 'characters');
  assert.equal(draft.canonStatus, 'canon');
  assert.equal(draft.relationships[0].targetId, 'entry-city');
  assert.equal(draft.references.length, 1);
  assert.equal(draft.evidence.length, 1);

  assert.throws(() => validateStoryBibleDraft({
    section: 'unknown',
    title: 'Mira',
    canonStatus: 'canon',
  }, records, { bookId: 'book-1' }), /valid Story Bible section/);

  assert.throws(() => validateStoryBibleDraft({
    section: 'characters',
    title: 'Mira',
    canonStatus: 'canon',
    relationships: [{ targetId: 'other-book', type: 'knows' }],
  }, records, { bookId: 'book-1' }), /same book/);

  assert.throws(() => validateStoryBibleDraft({
    section: 'characters',
    title: 'Mira',
    canonStatus: 'unverified',
  }, records, { bookId: 'book-1' }), /valid canon status/);
});

test('counts legacy grouped sections while recognising individual section entries', () => {
  assert.equal(getStoryBibleSection({ sections: { characters: [], locations: [] } }), 'canon-reference');
  assert.equal(getStoryBibleSection({ section: 'characters' }), 'characters');
  assert.equal(getStoryBibleSectionCount({ sections: { characters: [], locations: [] } }), 2);
  assert.equal(getStoryBibleSectionCount({ section: 'locations' }), 1);
});

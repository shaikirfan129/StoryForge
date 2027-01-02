import { createId } from '../../storage/idb-utils.js';

export const STORY_BIBLE_SECTIONS = Object.freeze([
  { id: 'characters', title: 'Characters', description: 'People, character profiles and personal canon.' },
  { id: 'locations', title: 'Locations & Geography', description: 'Places, maps, regions and physical geography.' },
  { id: 'organisations', title: 'Organisations & Factions', description: 'Groups, institutions, alliances and power structures.' },
  { id: 'worldbuilding', title: 'Worldbuilding & Cultures', description: 'Societies, customs, histories and everyday life.' },
  { id: 'systems', title: 'Rules, Powers & Systems', description: 'Magic, technology, abilities, laws and constraints.' },
  { id: 'timeline', title: 'Timeline & History', description: 'Dates, eras, historical records and chronology.' },
  { id: 'relationships', title: 'Relationships', description: 'Family, personal, political and other connections.' },
  { id: 'items', title: 'Objects & Items', description: 'Artifacts, equipment, heirlooms and important possessions.' },
  { id: 'events', title: 'Story Events & Plot', description: 'Major incidents, reveals, turning points and plot facts.' },
  { id: 'terminology', title: 'Terminology & Naming', description: 'Names, language, titles, phrases and conventions.' },
  { id: 'themes', title: 'Themes & Narrative', description: 'Themes, motifs, narrative rules and storytelling intent.' },
  { id: 'canon-reference', title: 'Additional Canon & References', description: 'Other established facts, source material and reference notes.' },
]);

export const STORY_BIBLE_CANON_STATUSES = Object.freeze([
  { id: 'canon', title: 'Canon' },
  { id: 'provisional', title: 'Provisional' },
  { id: 'disputed', title: 'Disputed' },
  { id: 'alternate', title: 'Alternate continuity' },
  { id: 'non-canon', title: 'Non-canon' },
  { id: 'deprecated', title: 'Deprecated' },
]);

const SECTION_IDS = new Set(STORY_BIBLE_SECTIONS.map(section => section.id));
const CANON_STATUSES = new Set(STORY_BIBLE_CANON_STATUSES.map(status => status.id));
const now = () => new Date().toISOString();

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function cleanText(value, label, { required = false, max = 12000 } = {}) {
  const text = String(value ?? '').trim();
  if (required && !text) throw new TypeError(label + ' is required.');
  if (text.length > max) throw new TypeError(label + ' must be ' + max + ' characters or fewer.');
  return text;
}

function parseLines(value, label, maxItems = 60) {
  const values = String(value ?? '').split(/\r?\n/).map(item => item.trim()).filter(Boolean);
  if (values.length > maxItems) throw new TypeError(label + ' supports up to ' + maxItems + ' lines.');
  return values;
}

export function parseStructuredFields(value) {
  const result = {};
  for (const [index, line] of parseLines(value, 'Structured fields').entries()) {
    const separator = line.indexOf(':');
    if (separator < 1) throw new TypeError('Structured field line ' + (index + 1) + ' must use “Field: value”.');
    const key = line.slice(0, separator).trim();
    const fieldValue = line.slice(separator + 1).trim();
    if (!key || !fieldValue) throw new TypeError('Structured field line ' + (index + 1) + ' needs both a name and a value.');
    if (key.length > 100 || fieldValue.length > 4000) throw new TypeError('Structured field names are limited to 100 characters and values to 4,000.');
    const normalisedKey = key.toLocaleLowerCase();
    if (Object.keys(result).some(existing => existing.toLocaleLowerCase() === normalisedKey)) {
      throw new TypeError('Structured field "' + key + '" is duplicated.');
    }
    result[key] = fieldValue;
  }
  return result;
}

export function parseTags(value) {
  const source = String(value ?? '').replace(/\r/g, '\n');
  const values = source.includes('\n') ? source.split('\n') : source.split(',');
  const tags = [...new Set(values.map(item => item.trim()).filter(Boolean))];
  if (tags.length > 40) throw new TypeError('An entry supports up to 40 tags.');
  for (const tag of tags) {
    if (tag.length > 80) throw new TypeError('Tags must be 80 characters or fewer.');
  }
  return tags;
}

export function parseReferences(value) {
  return parseLines(value, 'References', 30).map((line, index) => {
    const parts = line.split('|');
    const label = (parts.shift() ?? '').trim();
    const locator = (parts.shift() ?? '').trim();
    const note = parts.join('|').trim();
    if (!label) throw new TypeError('Reference line ' + (index + 1) + ' needs a label.');
    if (label.length > 200 || locator.length > 2000 || note.length > 2000) {
      throw new TypeError('Reference labels, locations and notes are too long.');
    }
    return { label, locator, note };
  });
}

export function parseEvidence(value) {
  return parseLines(value, 'Evidence', 30).map((line, index) => {
    const separator = line.indexOf('|');
    if (separator < 1) throw new TypeError('Evidence line ' + (index + 1) + ' must use “Claim | evidence”.');
    const claim = line.slice(0, separator).trim();
    const evidence = line.slice(separator + 1).trim();
    if (!claim || !evidence) throw new TypeError('Evidence line ' + (index + 1) + ' needs both a claim and supporting evidence.');
    if (claim.length > 500 || evidence.length > 4000) throw new TypeError('Evidence claims are limited to 500 characters and details to 4,000.');
    return { claim, evidence };
  });
}

export function parseRelationshipLines(value, records = [], currentId = null, bookId = null) {
  const relationships = [];
  const seen = new Set();
  for (const [index, line] of parseLines(value, 'Relationships', 50).entries()) {
    const separator = line.indexOf('|');
    const type = separator > -1 ? line.slice(0, separator).trim() : 'related to';
    const targetTitle = separator > -1 ? line.slice(separator + 1).trim() : line;
    if (!type || !targetTitle) throw new TypeError('Relationship line ' + (index + 1) + ' must use “relationship type | target title”.');
    if (type.length > 80) throw new TypeError('Relationship types must be 80 characters or fewer.');
    const matches = records.filter(record =>
      record.id !== currentId &&
      (!bookId || record.bookId === bookId) &&
      String(record.title ?? '').trim().toLocaleLowerCase() === targetTitle.toLocaleLowerCase(),
    );
    if (!matches.length) throw new TypeError('Relationship target "' + targetTitle + '" was not found in this book.');
    if (matches.length > 1) throw new TypeError('More than one entry is titled "' + targetTitle + '". Rename one before linking it.');
    const targetId = matches[0].id;
    if (seen.has(targetId)) throw new TypeError('Relationship target "' + targetTitle + '" is listed more than once.');
    seen.add(targetId);
    relationships.push({ targetId, type });
  }
  return relationships;
}

export function getStoryBibleSection(record) {
  return SECTION_IDS.has(record?.section) ? record.section : 'canon-reference';
}

export function getStoryBibleSectionCount(record) {
  if (!record || typeof record !== 'object') return 0;
  const legacy = record.sections ?? record.entries ?? record.data;
  if (Array.isArray(legacy)) return legacy.length;
  if (legacy && typeof legacy === 'object') return Object.keys(legacy).length;
  return record.section && SECTION_IDS.has(record.section) ? 1 : 0;
}

function formatStructuredFields(fields = {}) {
  return Object.entries(fields && typeof fields === 'object' && !Array.isArray(fields) ? fields : {})
    .map(([key, value]) => key + ': ' + String(value ?? ''))
    .join('\n');
}

function formatReferences(references = []) {
  return references.map(reference =>
    [reference.label ?? '', reference.locator ?? '', reference.note ?? ''].join(' | '),
  ).join('\n');
}

function formatEvidence(evidence = []) {
  return evidence.map(item => item.claim + ' | ' + item.evidence).join('\n');
}

function formatRelationships(relationships = [], records = []) {
  return relationships.map(relationship => {
    const target = records.find(record => record.id === relationship.targetId);
    return relationship.type + ' | ' + (target?.title ?? '[missing entry ' + relationship.targetId + ']');
  }).join('\n');
}

function sectionLabel(id) {
  return STORY_BIBLE_SECTIONS.find(section => section.id === id)?.title ?? 'Additional Canon & References';
}

function canonLabel(id) {
  return STORY_BIBLE_CANON_STATUSES.find(status => status.id === id)?.title ?? 'Provisional';
}

function dateLabel(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : 'Date not recorded';
}

function entrySearchText(record, records) {
  const relationships = Array.isArray(record.relationships) ? record.relationships : [];
  const tags = Array.isArray(record.tags) ? record.tags : (record.tags ? [String(record.tags)] : []);
  const fields = record.structuredFields && typeof record.structuredFields === 'object' && !Array.isArray(record.structuredFields)
    ? record.structuredFields
    : {};
  const references = Array.isArray(record.references) ? record.references : [];
  const evidence = Array.isArray(record.evidence) ? record.evidence : [];
  const targets = relationships.map(relationship =>
    records.find(item => item.id === relationship.targetId)?.title ?? '',
  );
  const legacy = record.sections ?? record.entries ?? record.data ?? {};
  return [
    record.title,
    record.description,
    record.section,
    record.canonStatus,
    ...tags,
    ...Object.entries(fields).flat(),
    ...references.flatMap(reference => [reference.label, reference.locator, reference.note]),
    ...evidence.flatMap(item => [item.claim, item.evidence]),
    ...targets,
    JSON.stringify(legacy),
  ].join(' ').toLocaleLowerCase();
}

function renderHeading(title, description = '') {
  return '<div class="page-heading"><p class="eyebrow">MODULE 07 · STORY BIBLE</p><h1>' + esc(title) +
    '</h1>' + (description ? '<p class="page-description">' + esc(description) + '</p>' : '') + '</div>';
}

function renderPicker(state) {
  if (!state.books.length) {
    return renderHeading('No book selected.', 'Create a book in Library before building its Story Bible.') +
      '<section class="empty-state"><h2>Your library is empty.</h2><p>The Story Bible belongs to a book and stays shared across its editions.</p>' +
      '<button class="button button--primary" type="button" data-route="library">Open Library</button></section>';
  }
  return [
    renderHeading('Choose a book.', 'Select a story universe to open its canon and reference records.'),
    '<section class="book-overview-picker" aria-label="Choose a book for the Story Bible">',
    state.books.map(book =>
      '<button class="book-overview-picker__item" type="button" data-story-bible-action="choose-book" data-book-id="' + esc(book.id) + '">' +
      '<span class="book-overview-picker__cover" aria-hidden="true">◈</span><span><strong>' + esc(book.title) +
      '</strong><small>' + esc(book.author || 'Author not set') + '</small></span><span aria-hidden="true">›</span></button>',
    ).join(''),
    '</section>',
  ].join('');
}

function renderSectionNavigation(state) {
  const counts = new Map(STORY_BIBLE_SECTIONS.map(section => [
    section.id,
    state.entries.filter(record => getStoryBibleSection(record) === section.id).length,
  ]));
  return [
    '<nav class="story-bible-sections" aria-label="Story Bible sections">',
    '<button type="button" class="story-bible-section' + (state.selectedSection === 'all' ? ' is-active' : '') +
      '" data-story-bible-action="section" data-section="all" aria-pressed="' + (state.selectedSection === 'all') + '">' +
      '<span>All sections</span><small>' + state.entries.length + '</small></button>',
    STORY_BIBLE_SECTIONS.map(section =>
      '<button type="button" class="story-bible-section' + (state.selectedSection === section.id ? ' is-active' : '') +
      '" data-story-bible-action="section" data-section="' + section.id + '" aria-pressed="' + (state.selectedSection === section.id) + '">' +
      '<span>' + esc(section.title) + '</span><small>' + counts.get(section.id) + '</small></button>',
    ).join(''),
    '</nav>',
  ].join('');
}

function renderEntryForm(state) {
  if (!state.editor) return '';
  const record = state.editor.record ?? {};
  const section = record.id ? getStoryBibleSection(record) : (state.selectedSection === 'all' ? 'characters' : state.selectedSection);
  const fields = formatStructuredFields(record.structuredFields);
  const references = formatReferences(Array.isArray(record.references) ? record.references : []);
  const evidence = formatEvidence(Array.isArray(record.evidence) ? record.evidence : []);
  const relationships = formatRelationships(Array.isArray(record.relationships) ? record.relationships : [], state.entries);
  const tags = Array.isArray(record.tags) ? record.tags : (record.tags ? [String(record.tags)] : []);
  return [
    '<section class="story-bible-editor" aria-labelledby="story-bible-editor-title">',
    '<div class="story-bible-editor__heading"><div><p class="eyebrow">' + (record.id ? 'UPDATE CANON RECORD' : 'NEW CANON RECORD') +
      '</p><h2 id="story-bible-editor-title">' + (record.id ? 'Edit entry' : 'Create entry') + '</h2></div>',
    '<button type="button" class="text-button" data-story-bible-action="cancel">Cancel</button></div>',
    '<form data-module-form="story-bible-entry" class="story-bible-form">',
    '<label>Section<select name="section">' + STORY_BIBLE_SECTIONS.map(item =>
      '<option value="' + item.id + '"' + (item.id === section ? ' selected' : '') + '>' + esc(item.title) + '</option>',
    ).join('') + '</select></label>',
    '<label>Title<input name="title" required maxlength="200" value="' + esc(record.title ?? '') + '" placeholder="Name this person, place, rule or fact"></label>',
    '<label>Description<textarea name="description" rows="3" maxlength="12000" placeholder="Describe what is established about this entry.">' + esc(record.description ?? '') + '</textarea></label>',
    '<div class="story-bible-form__grid">',
    '<label>Structured fields<textarea name="structuredFields" rows="5" placeholder="Age: 24&#10;Role: Cartographer&#10;First appearance: Chapter 3">' + esc(fields) + '</textarea><small>One field per line, using “Name: value”.</small></label>',
    '<label>Tags<textarea name="tags" rows="5" placeholder="protagonist&#10;royal family&#10;magic user">' + esc(tags.join('\n')) + '</textarea><small>One tag per line, or separate tags with commas.</small></label>',
    '</div>',
    '<label>Canon status<select name="canonStatus">' + STORY_BIBLE_CANON_STATUSES.map(item =>
      '<option value="' + item.id + '"' + ((record.canonStatus ?? 'provisional') === item.id ? ' selected' : '') + '>' + esc(item.title) + '</option>',
    ).join('') + '</select></label>',
    '<label>Relationships<textarea name="relationships" rows="3" placeholder="lives in | Aster City&#10;member of | The Meridian Guild">' + esc(relationships) +
      '</textarea><small>One per line: relationship type | exact title of another entry in this book.</small></label>',
    '<label>References<textarea name="references" rows="3" placeholder="Atlas of the North | https://example.com/atlas | Chapter 4 map source">' + esc(references) +
      '</textarea><small>One per line: label | URL or source location | note.</small></label>',
    '<label>Evidence<textarea name="evidence" rows="3" placeholder="The capital is Aster City | Confirmed in the royal charter, page 12.">' + esc(evidence) +
      '</textarea><small>One per line: claim | supporting evidence or rationale.</small></label>',
    '<div class="story-bible-form__actions"><button type="button" class="button button--quiet" data-story-bible-action="cancel">Cancel</button>',
    '<button type="submit" class="button button--primary">Save entry</button></div>',
    '</form></section>',
  ].join('');
}

function renderEntryCard(record, state) {
  const section = getStoryBibleSection(record);
  const status = record.canonStatus ?? 'provisional';
  const structuredFields = record.structuredFields && typeof record.structuredFields === 'object' && !Array.isArray(record.structuredFields)
    ? record.structuredFields
    : {};
  const fields = Object.entries(structuredFields);
  const references = Array.isArray(record.references) ? record.references : [];
  const evidence = Array.isArray(record.evidence) ? record.evidence : [];
  const relationships = Array.isArray(record.relationships) ? record.relationships : [];
  const tags = Array.isArray(record.tags) ? record.tags : (record.tags ? [String(record.tags)] : []);
  const legacy = record.sections ?? record.entries ?? record.data;
  const related = relationships.map(relationship => {
    const target = state.entries.find(item => item.id === relationship.targetId);
    return target
      ? '<li><strong>' + esc(relationship.type) + '</strong> ' + esc(target.title) + '</li>'
      : '';
  }).filter(Boolean).join('');
  return [
    '<article class="story-bible-entry" data-story-bible-entry="' + esc(record.id) + '">',
    '<div class="story-bible-entry__top"><div><span class="story-bible-entry__section">' + esc(sectionLabel(section)) + '</span>',
    '<h3>' + esc(record.title || 'Untitled entry') + '</h3></div>',
    '<span class="story-bible-canon story-bible-canon--' + esc(status) + '">' + esc(canonLabel(status)) + '</span></div>',
    record.description ? '<p class="story-bible-entry__description">' + esc(record.description) + '</p>' : '',
    tags.length ? '<div class="story-bible-tags">' + tags.map(tag => '<span>' + esc(tag) + '</span>').join('') + '</div>' : '',
    fields.length ? '<dl class="story-bible-fields">' + fields.map(([key, value]) =>
      '<div><dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd></div>',
    ).join('') + '</dl>' : '',
    legacy ? '<details class="story-bible-legacy"><summary>Imported legacy section data</summary><pre>' + esc(JSON.stringify(legacy, null, 2)) + '</pre></details>' : '',
    related ? '<div class="story-bible-entry__subsection"><strong>Relationships</strong><ul>' + related + '</ul></div>' : '',
    references.length ? '<div class="story-bible-entry__subsection"><strong>References</strong><ul>' + references.map(reference =>
      '<li><span>' + esc(reference.label) + '</span>' +
      (reference.locator ? ' · ' + esc(reference.locator) : '') +
      (reference.note ? '<small>' + esc(reference.note) + '</small>' : '') + '</li>',
    ).join('') + '</ul></div>' : '',
    evidence.length ? '<div class="story-bible-entry__subsection"><strong>Evidence</strong><ul>' + evidence.map(item =>
      '<li><span>' + esc(item.claim) + '</span><small>' + esc(item.evidence) + '</small></li>',
    ).join('') + '</ul></div>' : '',
    '<div class="story-bible-entry__footer"><small>Created ' + esc(dateLabel(record.createdAt)) + ' · Updated ' + esc(dateLabel(record.updatedAt)) + '</small>',
    '<div><button type="button" class="text-button" data-story-bible-action="edit" data-entry-id="' + esc(record.id) + '">Edit</button>',
    '<button type="button" class="text-button text-button--danger" data-story-bible-action="delete" data-entry-id="' + esc(record.id) + '">Delete</button></div></div>',
    '</article>',
  ].join('');
}

function renderStoryBible(state) {
  if (state.loading) {
    return renderHeading('Opening your Story Bible…', 'Loading the canon records for this book.') +
      '<section class="empty-state empty-state--compact"><span class="app-state-spinner" aria-hidden="true"></span><p>Reading saved reference entries.</p></section>';
  }
  if (state.error) {
    return renderHeading('Story Bible unavailable.', 'Your saved canon records have not been changed.') +
      '<section class="empty-state"><p>' + esc(state.error) + '</p><button class="button button--primary" type="button" data-story-bible-action="retry">Try again</button></section>';
  }
  if (!state.book) return renderPicker(state);

  const filtered = state.entries.filter(record => {
    if (state.selectedSection !== 'all' && getStoryBibleSection(record) !== state.selectedSection) return false;
    return !state.searchQuery || entrySearchText(record, state.entries).includes(state.searchQuery.toLocaleLowerCase());
  }).sort((left, right) => String(right.updatedAt ?? right.createdAt ?? '').localeCompare(String(left.updatedAt ?? left.createdAt ?? '')));

  const canonCount = state.entries.filter(record => record.canonStatus === 'canon').length;
  const provisionalCount = state.entries.filter(record => !record.canonStatus || record.canonStatus === 'provisional').length;
  const activeSection = state.selectedSection === 'all'
    ? 'All sections'
    : sectionLabel(state.selectedSection);
  return [
    renderHeading(state.book.title + ' · Story Bible', 'Maintain the facts, people and rules that make this story consistent.'),
    state.notice ? '<p class="story-bible-notice" role="status">' + esc(state.notice) + '</p>' : '',
    '<section class="story-bible-maintenance-entry"><div><strong>Vihaan Story Bible Maintenance</strong><p>Review manuscript discoveries, contradictions and continuity checks. Your approval is required before canon changes.</p></div><button type="button" class="button button--quiet" data-route="story-bible-maintenance">Open maintenance</button></section>',
    '<section class="story-bible-summary"><div><strong>' + state.entries.length + '</strong><span>entries</span></div>',
    '<div><strong>' + canonCount + '</strong><span>canon</span></div><div><strong>' + provisionalCount + '</strong><span>provisional</span></div></section>',
    renderSectionNavigation(state),
    '<section class="story-bible-workspace"><div class="story-bible-workspace__heading"><div><p class="eyebrow">CURRENT VIEW</p><h2>' +
      esc(activeSection) + '</h2><p>' + esc(state.selectedSection === 'all' ? 'Search every section in this book.' : STORY_BIBLE_SECTIONS.find(item => item.id === state.selectedSection)?.description ?? '') +
      '</p></div><button type="button" class="button button--primary" data-story-bible-action="new">＋ New entry</button></div>',
    '<form class="story-bible-search" data-module-form="story-bible-search"><label class="sr-only" for="story-bible-query">Search Story Bible</label>',
    '<input id="story-bible-query" name="query" type="search" value="' + esc(state.searchQuery) + '" placeholder="Search titles, descriptions, fields, tags and sources">',
    '<button type="submit" class="button button--quiet">Search</button>',
    (state.searchQuery ? '<button type="button" class="text-button" data-story-bible-action="clear-search">Clear</button>' : ''),
    '</form>',
    renderEntryForm(state),
    filtered.length
      ? '<div class="story-bible-entry-list">' + filtered.map(record => renderEntryCard(record, state)).join('') + '</div>'
      : '<section class="empty-state empty-state--compact"><span class="empty-state__icon">◈</span><h3>' +
        (state.searchQuery ? 'No matching canon records.' : 'Nothing has been added here yet.') + '</h3><p>' +
        (state.searchQuery ? 'Try another term or search all sections.' : 'Create the first entry in this part of the Story Bible.') + '</p>' +
        (!state.searchQuery ? '<button type="button" class="button button--primary" data-story-bible-action="new">Create first entry</button>' : '') +
        '</section>',
    '<div class="book-overview-footer"><button class="button button--quiet" type="button" data-route="book-overview">Back to Book Overview</button></div>',
    '</section>',
  ].join('');
}

export function validateStoryBibleDraft(input, records = [], { bookId, currentId = null } = {}) {
  if (!SECTION_IDS.has(input.section)) throw new TypeError('Choose a valid Story Bible section.');
  const title = cleanText(input.title, 'Entry title', { required: true, max: 200 });
  const description = cleanText(input.description, 'Description', { max: 12000 });
  if (!CANON_STATUSES.has(input.canonStatus)) throw new TypeError('Choose a valid canon status.');

  const structuredFields = input.structuredFields && typeof input.structuredFields === 'object' && !Array.isArray(input.structuredFields)
    ? structuredClone(input.structuredFields)
    : {};
  if (Object.keys(structuredFields).length > 60) throw new TypeError('An entry supports up to 60 structured fields.');
  for (const [key, value] of Object.entries(structuredFields)) {
    if (!key.trim() || key.length > 100 || typeof value !== 'string' || value.length > 4000) {
      throw new TypeError('Structured field names must be 1–100 characters and values must be strings of at most 4,000 characters.');
    }
  }

  const tags = [...new Set((input.tags ?? []).map(tag => cleanText(tag, 'Tag', { required: true, max: 80 })))];
  if (tags.length > 40) throw new TypeError('An entry supports up to 40 tags.');
  const references = (input.references ?? []).map(reference => ({
    label: cleanText(reference.label, 'Reference label', { required: true, max: 200 }),
    locator: cleanText(reference.locator, 'Reference location', { max: 2000 }),
    note: cleanText(reference.note, 'Reference note', { max: 2000 }),
  }));
  const evidence = (input.evidence ?? []).map(item => ({
    claim: cleanText(item.claim, 'Evidence claim', { required: true, max: 500 }),
    evidence: cleanText(item.evidence, 'Evidence detail', { required: true, max: 4000 }),
  }));
  const relationships = (input.relationships ?? []).map(relationship => ({
    targetId: cleanText(relationship.targetId, 'Relationship target', { required: true, max: 200 }),
    type: cleanText(relationship.type || 'related to', 'Relationship type', { required: true, max: 80 }),
  }));
  const seenTargets = new Set();
  for (const relationship of relationships) {
    if (relationship.targetId === currentId) throw new TypeError('An entry cannot be related to itself.');
    if (seenTargets.has(relationship.targetId)) throw new TypeError('Duplicate relationship targets are not allowed.');
    seenTargets.add(relationship.targetId);
    const target = records.find(record => record.id === relationship.targetId && record.bookId === bookId);
    if (!target) throw new TypeError('Every relationship must point to another entry in the same book.');
  }
  if (references.length > 30 || evidence.length > 30 || relationships.length > 50) {
    throw new TypeError('This entry exceeds the supported number of references, evidence items or relationships.');
  }
  return { section: input.section, title, description, structuredFields, tags, canonStatus: input.canonStatus, references, evidence, relationships };
}

export function createStoryBibleModule({
  storage,
  library,
  migration = Promise.resolve(),
  cryptoRef = globalThis.crypto,
} = {}) {
  if (!storage?.repository || !library?.getActiveBookId || !library?.getActiveBook ||
      !library?.openBook || !library?.subscribe) {
    throw new TypeError('Story Bible requires Module 02 storage and the Module 03 Library contract.');
  }

  const repository = storage.repository('storyBible');
  const subscribers = new Set();
  const state = {
    loading: true,
    error: null,
    notice: '',
    book: null,
    books: [],
    entries: [],
    selectedSection: 'all',
    searchQuery: '',
    editor: null,
  };

  let initialized = false;
  let destroyed = false;
  let generation = 0;
  let unsubscribeLibrary = null;

  function emit() {
    for (const subscriber of subscribers) subscriber();
  }

  async function refresh() {
    if (destroyed) return;
    const currentGeneration = ++generation;
    state.loading = true;
    state.error = null;
    emit();
    try {
      state.books = library.state.books.filter(book => !book.deletedAt);
      const bookId = library.getActiveBookId();
      if (!bookId) {
        state.book = null;
        state.entries = [];
        state.loading = false;
        emit();
        return;
      }
      const [book, allEntries] = await Promise.all([library.getActiveBook(), repository.getAll()]);
      if (currentGeneration !== generation || destroyed) return;
      if (!book || book.deletedAt) throw new Error('The selected book is no longer available.');
      if (state.book && state.book.id !== bookId) {
        state.selectedSection = 'all';
        state.searchQuery = '';
        state.editor = null;
      }
      state.book = book;
      state.entries = allEntries.filter(record => record.bookId === bookId);
      state.loading = false;
      if (state.editor?.record?.id) {
        const refreshed = state.entries.find(record => record.id === state.editor.record.id);
        if (refreshed) state.editor = { record: refreshed };
        else state.editor = null;
      }
      emit();
    } catch (error) {
      if (currentGeneration !== generation || destroyed) return;
      state.error = error.message || String(error);
      state.loading = false;
      emit();
    }
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    await Promise.resolve(migration).catch(() => {});
    if (destroyed) return;
    if (!unsubscribeLibrary) unsubscribeLibrary = library.subscribe(() => { void refresh(); });
    await refresh();
  }

  async function saveEntry(form) {
    if (!state.book || library.getActiveBookId() !== state.book.id) {
      throw new Error('The selected book changed. Reopen its Story Bible before saving this entry.');
    }
    const data = new FormData(form);
    const current = state.editor?.record ?? null;
    const id = current?.id ?? createId(cryptoRef);
    const relationships = parseRelationshipLines(data.get('relationships'), state.entries, id, state.book.id);
    const draft = validateStoryBibleDraft({
      section: data.get('section'),
      title: data.get('title'),
      description: data.get('description'),
      structuredFields: parseStructuredFields(data.get('structuredFields')),
      tags: parseTags(data.get('tags')),
      canonStatus: data.get('canonStatus'),
      relationships,
      references: parseReferences(data.get('references')),
      evidence: parseEvidence(data.get('evidence')),
    }, state.entries, { bookId: state.book.id, currentId: id });
    const existing = current ? await repository.get(id) : null;
    if (current && (!existing || existing.bookId !== state.book.id)) {
      throw new Error('This Story Bible entry no longer belongs to the selected book.');
    }
    const record = {
      ...(existing ?? {}),
      ...draft,
      id,
      bookId: state.book.id,
      createdAt: existing?.createdAt ?? now(),
      updatedAt: now(),
    };
    const revision = {
      id: createId(cryptoRef),
      bookId: state.book.id,
      targetEntryId: id,
      action: existing ? 'updated' : 'created',
      beforeSnapshot: existing ? structuredClone(existing) : null,
      afterSnapshot: structuredClone(record),
      source: 'manual',
      createdAt: now(),
    };
    await storage.batchWrite({
      puts: [
        { storeName: 'storyBible', record },
        { storeName: 'storyBibleRevisions', record: revision },
      ],
    });
    state.editor = null;
    state.notice = existing ? 'Canon record updated.' : 'Canon record created.';
    state.searchQuery = '';
    state.selectedSection = draft.section;
    await refresh();
  }

  async function deleteEntry(id) {
    if (!state.book || library.getActiveBookId() !== state.book.id) {
      throw new Error('The selected book changed. Reopen its Story Bible before deleting an entry.');
    }
    const record = await repository.get(id);
    if (!record || record.bookId !== state.book.id) {
      throw new Error('This Story Bible entry no longer belongs to the selected book.');
    }
    const currentEntries = (await repository.getAll()).filter(item => item.bookId === state.book.id);
    const puts = [];
    const deletes = [{ storeName: 'storyBible', id }];
    const revisions = [];
    for (const other of currentEntries) {
      const relationships = (other.relationships ?? []).filter(item => item.targetId !== id);
      if (relationships.length !== (other.relationships ?? []).length) {
        const updated = { ...other, relationships, updatedAt: now() };
        puts.push({ storeName: 'storyBible', record: updated });
        revisions.push({
          id: createId(cryptoRef),
          bookId: state.book.id,
          targetEntryId: other.id,
          action: 'updated',
          beforeSnapshot: structuredClone(other),
          afterSnapshot: structuredClone(updated),
          source: 'manual-delete-link-cleanup',
          createdAt: now(),
        });
      }
    }
    revisions.push({
      id: createId(cryptoRef),
      bookId: state.book.id,
      targetEntryId: id,
      action: 'deleted',
      beforeSnapshot: structuredClone(record),
      afterSnapshot: null,
      source: 'manual',
      createdAt: now(),
    });
    await storage.batchWrite({
      puts: [...puts, ...revisions.map(revision => ({ storeName: 'storyBibleRevisions', record: revision }))],
      deletes,
    });
    if (state.editor?.record?.id === id) state.editor = null;
    state.notice = 'Entry deleted. Links to it were removed from the other canon records.';
    await refresh();
  }

  async function handleClick(event) {
    const button = event.target.closest?.('[data-story-bible-action]');
    if (!button) return;
    event.preventDefault();
    const action = button.dataset.storyBibleAction;
    try {
      switch (action) {
        case 'section': {
          if (state.editor) {
            state.notice = 'Save or cancel the open entry before changing sections.';
            emit();
            return;
          }
          state.selectedSection = button.dataset.section;
          state.searchQuery = '';
          state.notice = '';
          emit();
          return;
        }
        case 'choose-book':
          if (!library.openBook(button.dataset.bookId)) throw new Error('That book is no longer available. Refresh your library and choose another.');
          state.selectedSection = 'all';
          state.searchQuery = '';
          state.editor = null;
          await refresh();
          return;
        case 'new':
          if (!state.book) return;
          if (state.editor) {
            state.notice = 'Save or cancel the open entry before creating another one.';
            emit();
            return;
          }
          state.editor = { record: null };
          state.notice = '';
          emit();
          return;
        case 'edit': {
          if (state.editor) {
            state.notice = 'Save or cancel the open entry before editing another one.';
            emit();
            return;
          }
          const record = state.entries.find(item => item.id === button.dataset.entryId);
          if (!record) throw new Error('This Story Bible entry is no longer available.');
          state.editor = { record: structuredClone(record) };
          state.selectedSection = getStoryBibleSection(record);
          state.notice = '';
          emit();
          return;
        }
        case 'cancel':
          state.editor = null;
          state.notice = '';
          emit();
          return;
        case 'delete':
          if (state.editor) {
            state.notice = 'Save or cancel the open entry before deleting another one.';
            emit();
            return;
          }
          if (globalThis.confirm && !globalThis.confirm('Delete this Story Bible entry? References from other entries will also be removed.')) return;
          await deleteEntry(button.dataset.entryId);
          return;
        case 'clear-search':
          state.searchQuery = '';
          emit();
          return;
        case 'retry':
          await refresh();
          return;
        default:
          return;
      }
    } catch (error) {
      state.notice = error.message || String(error);
      emit();
    }
  }

  async function handleSubmit(event) {
    const form = event.target.closest?.('form[data-module-form]');
    if (!form) return;
    event.preventDefault();
    try {
      if (form.dataset.moduleForm === 'story-bible-entry') {
        await saveEntry(form);
      } else if (form.dataset.moduleForm === 'story-bible-search') {
        state.searchQuery = String(new FormData(form).get('query') ?? '').trim();
        state.selectedSection = state.selectedSection || 'all';
        state.notice = '';
        emit();
      }
    } catch (error) {
      state.notice = error.message || String(error);
      emit();
    }
  }

  const descriptor = Object.freeze({
    id: 'module-07-story-bible',
    name: 'Story Bible',
    version: '1.0.0',
    screens: {
      'story-bible': () => renderStoryBible(state),
    },
  });

  return Object.freeze({
    descriptor,
    initialize,
    refresh,
    subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
    handleClick,
    handleSubmit,
    get state() {
      return {
        loading: state.loading,
        error: state.error,
        book: state.book ? structuredClone(state.book) : null,
        entries: state.entries.map(record => structuredClone(record)),
        selectedSection: state.selectedSection,
        searchQuery: state.searchQuery,
        editingEntryId: state.editor?.record?.id ?? null,
      };
    },
    destroy() {
      destroyed = true;
      generation += 1;
      unsubscribeLibrary?.();
      unsubscribeLibrary = null;
      subscribers.clear();
    },
  });
}

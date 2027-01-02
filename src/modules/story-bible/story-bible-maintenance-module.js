import { createId } from '../../storage/idb-utils.js';
import { STORY_BIBLE_SECTIONS, validateStoryBibleDraft } from './story-bible-module.js?v=20270102-module09-story-bible-maintenance-1';
import { getChapterContextText } from '../writing/writing-module.js?v=20270102-module09-audit-1';

const SECTION_IDS = new Set(STORY_BIBLE_SECTIONS.map(section => section.id));
const now = () => new Date().toISOString();
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const clipped = (value, max = 4000) => String(value ?? '').trim().slice(0, max);

function stableStringify(value) {
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key =>
      JSON.stringify(key) + ':' + stableStringify(value[key]),
    ).join(',') + '}';
  }
  return JSON.stringify(value);
}

function hashText(value) {
  const source = String(value ?? '');
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function chapterText(chapter) {
  return getChapterContextText(chapter);
}

function extractJson(content) {
  const fence = String.fromCharCode(96).repeat(3);
  const fencePattern = new RegExp('^' + fence + '(?:json)?\\s*', 'i');
  const source = String(content ?? '').trim()
    .replace(fencePattern, '')
    .replace(new RegExp('\\s*' + fence + '$'), '')
    .trim();
  const first = source.indexOf('{');
  if (first < 0) throw new TypeError("Vihaan did not return the required JSON proposal object.");
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = first; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') quoted = false;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === '{') depth += 1;
    else if (character === '}') {
      depth -= 1;
      if (depth === 0) return JSON.parse(source.slice(first, index + 1));
    }
  }
  throw new TypeError('Vihaan returned incomplete JSON. No proposals were saved.');
}

function safeStructuredFields(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).slice(0, 40).map(([key, item]) => [
    clipped(key, 100),
    clipped(item, 2000),
  ]).filter(([key, item]) => key && item));
}

function safeTags(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(item => clipped(item, 80)).filter(Boolean))].slice(0, 30);
}

function safeRelationships(value, entries, bookId, selfId = null) {
  if (!Array.isArray(value)) return [];
  const result = [];
  const seen = new Set();
  for (const relation of value.slice(0, 30)) {
    const targetId = clipped(relation?.targetEntryId ?? relation?.targetId, 200);
    const type = clipped(relation?.type || 'related to', 80);
    const target = entries.find(entry => entry.id === targetId && entry.bookId === bookId);
    if (!target) throw new TypeError('A proposed relationship points to an unknown entry in this book.');
    if (targetId === selfId || !type || seen.has(targetId)) throw new TypeError('A proposed relationship is a duplicate, self-link or invalid type.');
    seen.add(targetId);
    result.push({ targetId, type });
  }
  return result;
}

/**
 * Validate Vihaan's structured extraction against the actual manuscript.
 * An evidence quote must be an exact, contiguous substring of the selected
 * chapter. Invalid suggestions are discarded instead of being stored as facts.
 */
export function parseMaintenanceAnalysis(content, { chapter, entries = [], bookId } = {}) {
  if (!chapter?.id || !bookId) throw new TypeError('A selected book and chapter are required to validate Vihaan suggestions.');
  const parsed = extractJson(content);
  if (!parsed || !Array.isArray(parsed.proposals)) {
    throw new TypeError('Vihaan response must contain a proposals array.');
  }
  if (parsed.proposals.length > 30) throw new RangeError('Vihaan returned more than 30 proposals. Re-run the analysis on a smaller chapter.');
  const source = chapterText(chapter);
  if (!source) throw new TypeError('The selected chapter does not contain readable manuscript text.');

  const proposals = [];
  const discarded = [];
  for (const [index, item] of parsed.proposals.entries()) {
    try {
      const kind = clipped(item?.kind, 40);
      if (!['new-entry', 'update-entry', 'contradiction', 'continuity-error'].includes(kind)) {
        throw new TypeError('Unknown suggestion type.');
      }
      const title = clipped(item.title, 200);
      const claim = clipped(item.claim, 600);
      const summary = clipped(item.summary, 1800);
      if (!title || !claim || !summary) throw new TypeError('A suggestion needs a title, claim and summary.');

      const evidenceSource = Array.isArray(item.evidence) ? item.evidence : [];
      if (!evidenceSource.length || evidenceSource.length > 8) throw new TypeError('A suggestion needs 1–8 evidence excerpts.');
      const evidence = evidenceSource.map(excerpt => {
        const quote = clipped(excerpt?.quote, 1000);
        const explanation = clipped(excerpt?.explanation, 800);
        const offset = quote ? source.indexOf(quote) : -1;
        if (quote.length < 8 || offset < 0) {
          throw new TypeError('An evidence quote could not be verified in the selected chapter.');
        }
        return {
          chapterId: chapter.id,
          chapterTitle: clipped(chapter.title, 240),
          quote,
          explanation,
          startOffset: offset,
          endOffset: offset + quote.length,
        };
      });

      const targetEntryId = clipped(item.targetEntryId, 200) || null;
      const target = targetEntryId
        ? entries.find(entry => entry.id === targetEntryId && entry.bookId === bookId)
        : null;
      if (targetEntryId && !target) throw new TypeError('The referenced canon entry is not in this book.');
      if (kind === 'update-entry' && !target) throw new TypeError('An update suggestion must identify an existing canon entry.');
      if (kind === 'new-entry' && target) throw new TypeError('A new-entry suggestion cannot target an existing entry.');

      if ((kind === 'contradiction' || kind === 'continuity-error') && item.proposedChange != null) {
        throw new TypeError('A contradiction or continuity finding cannot include a canon-change payload. Submit a separate new-entry or update-entry proposal for an explicit author decision.');
      }
      const proposedChange = item.proposedChange && typeof item.proposedChange === 'object' &&
        !Array.isArray(item.proposedChange) ? item.proposedChange : null;
      let proposedRecord = null;
      if (proposedChange) {
        const section = SECTION_IDS.has(proposedChange.section)
          ? proposedChange.section
          : (target?.section ?? item.section);
        if (!SECTION_IDS.has(section)) throw new TypeError('The proposed Story Bible section is invalid.');
        const proposedTitle = clipped(proposedChange.title || (target ? target.title : title), 200);
        if (!proposedTitle) throw new TypeError('The proposed canon entry needs a title.');
        const mergedFields = {
          ...(target?.structuredFields ?? {}),
          ...safeStructuredFields(proposedChange.structuredFields),
        };
        const relationships = proposedChange.relationships === undefined
          ? (target?.relationships ?? [])
          : safeRelationships(proposedChange.relationships, entries, bookId, target?.id ?? null);
        const existingEvidence = Array.isArray(target?.evidence) ? target.evidence : [];
        proposedRecord = {
          ...(target ? structuredClone(target) : {}),
          id: target?.id ?? null,
          bookId,
          section,
          title: proposedTitle,
          description: clipped(proposedChange.description ?? target?.description ?? summary, 12000),
          structuredFields: mergedFields,
          tags: proposedChange.tags === undefined ? (target?.tags ?? []) : safeTags(proposedChange.tags),
          canonStatus: target?.canonStatus ?? 'provisional',
          relationships,
          references: target?.references ?? [],
          evidence: [...existingEvidence, ...evidence.map(excerpt => ({
            claim,
            evidence: chapter.title + ': “' + excerpt.quote + '”' +
              (excerpt.explanation ? ' — ' + excerpt.explanation : ''),
          }))].slice(-30),
        };
      } else if (kind === 'new-entry' || kind === 'update-entry') {
        throw new TypeError('A canon-entry suggestion must include a proposedChange object.');
      }

      const confidence = Number(item.confidence);
      if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
        throw new TypeError('Suggestion confidence must be a number from 0 to 1.');
      }

      proposals.push({
        kind,
        title,
        claim,
        summary,
        confidence,
        targetEntryId: target?.id ?? null,
        section: proposedRecord?.section ?? target?.section ?? (SECTION_IDS.has(item.section) ? item.section : 'canon-reference'),
        canonComparison: clipped(item.canonComparison, 1600),
        evidence,
        baseSnapshot: target ? structuredClone(target) : null,
        proposedRecord,
      });
    } catch (error) {
      discarded.push({ index, reason: error.message || String(error) });
    }
  }

  return Object.freeze({
    summary: clipped(parsed.summary, 2000),
    proposals,
    discarded,
  });
}

function sectionLabel(id) {
  return STORY_BIBLE_SECTIONS.find(section => section.id === id)?.title ?? 'Additional Canon & References';
}

function statusLabel(status) {
  return ({ pending: 'Needs review', approved: 'Approved', rejected: 'Rejected', stale: 'Needs re-analysis' })[status] ?? status;
}

function renderPicker() {
  return [
    '<section class="empty-state"><h2>Choose a book first.</h2><p>Open a book in Library, then return to Story Bible Maintenance.</p>',
    '<button type="button" class="button button--primary" data-route="library">Open Library</button></section>',
  ].join('');
}

function renderProposal(proposal, state) {
  const target = state.entries.find(entry => entry.id === proposal.targetEntryId);
  const evidence = (proposal.evidence ?? []).map(item =>
    '<blockquote class="maintenance-evidence"><p>“' + esc(item.quote) + '”</p>' +
    '<small>' + esc(item.chapterTitle) + ' · characters ' + item.startOffset + '–' + item.endOffset + '</small>' +
    (item.explanation ? '<span>' + esc(item.explanation) + '</span>' : '') + '</blockquote>',
  ).join('');
  const fields = proposal.proposedRecord
    ? Object.entries(proposal.proposedRecord.structuredFields ?? {}).slice(0, 8)
      .map(([key, value]) => '<li><strong>' + esc(key) + ':</strong> ' + esc(value) + '</li>').join('')
    : '';
  return [
    '<article class="maintenance-proposal" data-maintenance-proposal="' + esc(proposal.id) + '">',
    '<div class="maintenance-proposal__top"><div><span class="maintenance-kind">' + esc(proposal.kind.replace('-', ' ')) + '</span>',
    '<h3>' + esc(proposal.title) + '</h3></div><span class="maintenance-status maintenance-status--' + esc(proposal.status) + '">' + esc(statusLabel(proposal.status)) + '</span></div>',
    '<p>' + esc(proposal.summary) + '</p>',
    '<div class="maintenance-meta"><span>Confidence ' + Math.round(proposal.confidence * 100) + '%</span>' +
    (target ? '<span>Compares with: ' + esc(target.title) + '</span>' : '') +
    (proposal.section ? '<span>' + esc(sectionLabel(proposal.section)) + '</span>' : '') + '</div>',
    proposal.canonComparison ? '<div class="maintenance-comparison"><strong>Canon comparison</strong><p>' + esc(proposal.canonComparison) + '</p></div>' : '',
    evidence,
    fields ? '<details class="maintenance-change"><summary>Proposed structured fields</summary><ul>' + fields + '</ul>' +
      '<p><strong>Proposed description:</strong> ' + esc(proposal.proposedRecord.description) + '</p></details>' : '',
    '<div class="maintenance-proposal__actions">',
    proposal.status === 'pending'
      ? '<button type="button" class="button button--primary" data-maintenance-action="approve" data-proposal-id="' + esc(proposal.id) + '">' +
        (proposal.proposedRecord ? 'Approve canon change' : 'Confirm finding') + '</button>' +
        '<button type="button" class="button button--quiet" data-maintenance-action="reject" data-proposal-id="' + esc(proposal.id) + '">Reject</button>'
      : '',
    '</div>',
    proposal.status === 'stale' ? '<p class="maintenance-warning">The manuscript or target canon changed after analysis. Re-run the analysis before applying this suggestion.</p>' : '',
    '</article>',
  ].join('');
}

function renderRevisionSnapshot(label, snapshot) {
  if (!snapshot) {
    return '<div class="maintenance-revision__snapshot"><strong>' + esc(label) + '</strong><p>No entry</p></div>';
  }
  const fields = Object.entries(snapshot.structuredFields ?? {}).slice(0, 12)
    .map(([key, value]) => '<li><strong>' + esc(key) + ':</strong> ' + esc(value) + '</li>').join('');
  return [
    '<div class="maintenance-revision__snapshot"><strong>' + esc(label) + '</strong>',
    '<p><b>' + esc(snapshot.title ?? 'Untitled entry') + '</b> · ' + esc(sectionLabel(snapshot.section)) + '</p>',
    '<p>' + esc(snapshot.description ?? '') + '</p>',
    snapshot.canonStatus ? '<small>Canon status: ' + esc(snapshot.canonStatus) + '</small>' : '',
    fields ? '<ul>' + fields + '</ul>' : '',
    '</div>',
  ].join('');
}

function renderRevision(revision, state) {
  const prior = revision.beforeSnapshot;
  const next = revision.afterSnapshot;
  const entry = next ?? prior ?? state.entries.find(item => item.id === revision.targetEntryId);
  const title = entry?.title ?? '[Deleted canon entry]';
  const action = ({ created: 'Created', updated: 'Updated', deleted: 'Deleted', reverted: 'Reverted' })[revision.action] ?? revision.action;
  const reverted = state.revisions.some(item => item.revertsRevisionId === revision.id);
  const canRevert = ['created', 'updated', 'deleted'].includes(revision.action) && !reverted;
  const evidence = (revision.evidence ?? []).map(item =>
    '<blockquote class="maintenance-evidence"><p>“' + esc(item.quote) + '”</p>' +
    (item.chapterTitle ? '<small>' + esc(item.chapterTitle) + '</small>' : '') + '</blockquote>',
  ).join('');
  return [
    '<article class="maintenance-revision" data-maintenance-revision="' + esc(revision.id) + '">',
    '<div class="maintenance-revision__heading"><div><strong>' + esc(action) + ': ' + esc(title) + '</strong><small>' +
    esc(new Date(revision.createdAt).toLocaleString()) + ' · ' + esc(revision.source ?? 'author') +
    (revision.sourceChapterTitle ? ' · ' + esc(revision.sourceChapterTitle) : '') + '</small></div>',
    canRevert
      ? '<button type="button" class="text-button" data-maintenance-action="revert" data-revision-id="' + esc(revision.id) + '">Revert</button>'
      : (reverted ? '<span class="maintenance-reverted">Reverted</span>' : ''),
    '</div>',
    '<details class="maintenance-revision__details"><summary>View before / after</summary>',
    '<div class="maintenance-revision__snapshots">',
    renderRevisionSnapshot('Before', prior),
    renderRevisionSnapshot('After', next),
    '</div>', evidence, '</details>',
    '</article>',
  ].join('');
}

function renderMaintenance(state, aiAvailable) {
  if (state.loading) {
    return '<section class="empty-state"><span class="app-state-spinner" aria-hidden="true"></span><h2>Opening canon maintenance…</h2></section>';
  }
  if (state.error) {
    return '<section class="empty-state" role="alert"><h2>Maintenance workspace unavailable.</h2><p>' + esc(state.error) + '</p>' +
      '<button class="button button--primary" type="button" data-maintenance-action="retry">Try again</button></section>';
  }
  if (!state.book) return renderPicker();

  const pending = state.proposals.filter(item => item.status === 'pending');
  const reviewed = state.proposals.filter(item => item.status !== 'pending');
  return [
    '<section class="page-heading"><p class="eyebrow">MODULE 09 · VIHAAN STORY BIBLE MAINTENANCE</p>',
    '<h1>' + esc(state.book.title) + ' · Canon review</h1>',
    '<p class="page-description">Vihaan can find possible story facts, contradictions and continuity problems. Nothing becomes canon until you approve it.</p></section>',
    state.notice ? '<p class="story-bible-notice" role="status">' + esc(state.notice) + '</p>' : '',
    '<section class="maintenance-rule"><strong>Author authority is active.</strong><span>Analysis creates proposals only. Existing canon is never changed by an AI response.</span></section>',
    '<section class="maintenance-analyser"><div><p class="eyebrow">MANUSCRIPT ANALYSIS</p><h2>Analyse a chapter</h2>',
    '<p>Compare the selected manuscript against this book’s Story Bible.</p></div>',
    state.chapters.length
      ? '<form class="maintenance-analyser__form" data-module-form="maintenance-analyze"><label>Chapter<select name="chapterId">' +
        state.chapters.map(chapter => '<option value="' + esc(chapter.id) + '"' + (chapter.id === state.selectedChapterId ? ' selected' : '') + '>' +
          esc(chapter.title || 'Untitled chapter') + '</option>').join('') +
        '</select></label><button type="submit" class="button button--primary"' + (state.analyzing || !aiAvailable ? ' disabled' : '') + '>' +
        (state.analyzing ? 'Analysing…' : 'Analyse with Vihaan') + '</button></form>'
      : '<p class="maintenance-empty">There are no chapters in the active edition yet.</p>',
    !aiAvailable ? '<p class="maintenance-warning">Vihaan is unavailable. Check that the AI architecture is enabled and an OpenRouter key is saved in Settings.</p>' : '',
    state.lastAnalysisSummary ? '<p class="maintenance-analysis-summary">' + esc(state.lastAnalysisSummary) + '</p>' : '',
    state.discardedCount ? '<p class="maintenance-warning">' + state.discardedCount + ' unverified suggestion(s) were discarded because their evidence could not be matched to the manuscript.</p>' : '',
    '</section>',
    '<section class="maintenance-section"><div class="section-heading"><h2>Author review queue</h2><span>' + pending.length + ' pending</span></div>',
    pending.length ? pending.map(proposal => renderProposal(proposal, state)).join('') :
      '<section class="empty-state empty-state--compact"><h3>No pending suggestions.</h3><p>Run an analysis to look for new story information and continuity issues.</p></section>',
    '</section>',
    reviewed.length ? '<details class="maintenance-section maintenance-reviewed"><summary>Reviewed suggestions (' + reviewed.length + ')</summary>' +
      reviewed.map(proposal => renderProposal(proposal, state)).join('') + '</details>' : '',
    '<section class="maintenance-section"><div class="section-heading"><h2>Canon change history</h2><span>' + state.revisions.length + ' revision(s)</span></div>',
    state.revisions.length
      ? state.revisions.map(revision => renderRevision(revision, state)).join('')
      : '<section class="empty-state empty-state--compact"><h3>No canon changes recorded yet.</h3><p>Approved AI proposals and manual Story Bible edits will appear here.</p></section>',
    '</section>',
    '<div class="book-overview-footer"><button class="button button--quiet" type="button" data-route="story-bible">Back to Story Bible</button></div>',
  ].join('');
}

export function createStoryBibleMaintenanceModule({
  storage,
  library,
  editionManagement,
  writing,
  appState = null,
  vihaan = null,
  migration = Promise.resolve(),
  cryptoRef = globalThis.crypto,
} = {}) {
  if (!storage?.repository || typeof storage.batchWrite !== 'function' ||
      !library?.getActiveBookId || !library?.getActiveBook || !library?.subscribe) {
    throw new TypeError('Module 09 requires Module 02 atomic storage and the Module 03 Library contract.');
  }

  const chapters = storage.repository('chapters');
  const storyBible = storage.repository('storyBible');
  const proposalsRepository = storage.repository('storyBibleProposals');
  const revisionsRepository = storage.repository('storyBibleRevisions');
  const subscribers = new Set();
  const state = {
    loading: true,
    error: null,
    notice: '',
    book: null,
    chapters: [],
    entries: [],
    proposals: [],
    revisions: [],
    selectedChapterId: null,
    analyzing: false,
    lastAnalysisSummary: '',
    discardedCount: 0,
  };

  let initialized = false;
  let destroyed = false;
  let generation = 0;
  let unsubscribeLibrary = null;
  let unsubscribeAppState = null;
  let lastRoute = appState?.getSnapshot?.().route ?? null;

  function emit() {
    for (const subscriber of subscribers) subscriber();
  }

  function activeEditionId() {
    return editionManagement?.getActiveEditionId?.() ?? writing?.state?.activeEditionId ?? null;
  }

  async function refresh() {
    if (destroyed) return;
    const currentGeneration = ++generation;
    state.loading = true;
    state.error = null;
    emit();
    try {
      const bookId = library.getActiveBookId();
      if (!bookId) {
        state.book = null;
        state.chapters = [];
        state.entries = [];
        state.proposals = [];
        state.revisions = [];
        state.loading = false;
        emit();
        return;
      }
      const [book, allChapters, allEntries, allProposals, allRevisions] = await Promise.all([
        library.getActiveBook(),
        chapters.getAll(),
        storyBible.getAll(),
        proposalsRepository.getAll(),
        revisionsRepository.getAll(),
      ]);
      if (currentGeneration !== generation || destroyed) return;
      if (!book || book.deletedAt) throw new Error('The selected book is no longer available.');
      const editionId = activeEditionId();
      const chapterRecords = allChapters.filter(chapter =>
        chapter.bookId === bookId && (!editionId || chapter.editionId === editionId),
      ).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
      const currentSelection = state.selectedChapterId;
      state.book = book;
      state.chapters = chapterRecords;
      state.entries = allEntries.filter(record => record.bookId === bookId);
      state.proposals = allProposals.filter(record => record.bookId === bookId)
        .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
      state.revisions = allRevisions.filter(record => record.bookId === bookId)
        .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
      const activeChapterId = writing?.state?.activeChapterId ?? writing?.state?.activeChapter?.id ?? null;
      state.selectedChapterId = chapterRecords.some(chapter => chapter.id === currentSelection)
        ? currentSelection
        : (chapterRecords.some(chapter => chapter.id === activeChapterId) ? activeChapterId : chapterRecords[0]?.id ?? null);
      state.loading = false;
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
    if (!unsubscribeAppState && typeof appState?.subscribe === 'function') {
      unsubscribeAppState = appState.subscribe(() => {
        const nextRoute = appState.getSnapshot().route;
        const enteredMaintenance = nextRoute === 'story-bible-maintenance' && lastRoute !== 'story-bible-maintenance';
        lastRoute = nextRoute;
        if (enteredMaintenance) void refresh();
      });
    }
    await refresh();
  }

  async function analyzeChapter(chapterId) {
    if (state.analyzing) throw new Error('A manuscript analysis is already running.');
    const bookId = library.getActiveBookId();
    if (!bookId || !state.book || state.book.id !== bookId) throw new Error('Open a book before analysing a chapter.');
    if (!vihaan?.assist) throw new Error('Vihaan is unavailable. Enable Module 08 and configure the AI provider first.');
    const chapter = await chapters.get(chapterId);
    const editionId = activeEditionId();
    if (!chapter || chapter.bookId !== bookId || (editionId && chapter.editionId !== editionId)) {
      throw new Error('Select a chapter from the active book and edition.');
    }
    const manuscript = chapterText(chapter);
    if (!manuscript) throw new Error('The selected chapter has no readable manuscript text.');

    state.analyzing = true;
    state.selectedChapterId = chapterId;
    state.notice = 'Vihaan is comparing the chapter against existing canon. Nothing will be changed automatically.';
    state.lastAnalysisSummary = '';
    state.discardedCount = 0;
    emit();

    try {
      const response = await vihaan.assist({
        template: 'story-bible-maintenance',
        message: 'Analyse the selected chapter for story facts, possible new entries, new events, changed information, contradictions and continuity errors. Return the structured JSON required by the system instructions. Do not claim that anything is canon.',
        bookId,
        editionId: chapter.editionId ?? editionId ?? undefined,
        chapterId,
        includeChapterContent: true,
        includeStoryBible: true,
        maxBibleEntries: 80,
        maxChapterCharacters: 40000,
        maxTokens: 4000,
        temperature: 0.2,
      });
      if (library.getActiveBookId() !== bookId || activeEditionId() !== editionId) {
        throw new Error('The active book or edition changed during analysis. No proposals were saved.');
      }
      const parsed = parseMaintenanceAnalysis(response.content, {
        chapter,
        entries: await storyBible.getAll().then(records => records.filter(record => record.bookId === bookId)),
        bookId,
      });
      const analysisId = createId(cryptoRef);
      const createdAt = now();
      const records = parsed.proposals.map(proposal => ({
        id: createId(cryptoRef),
        bookId,
        analysisId,
        sourceChapterId: chapter.id,
        sourceChapterTitle: chapter.title,
        sourceChapterUpdatedAt: chapter.updatedAt ?? null,
        sourceEditionId: chapter.editionId ?? null,
        sourceTextHash: hashText(manuscript),
        kind: proposal.kind,
        title: proposal.title,
        claim: proposal.claim,
        summary: proposal.summary,
        confidence: proposal.confidence,
        targetEntryId: proposal.targetEntryId,
        section: proposal.section,
        canonComparison: proposal.canonComparison,
        evidence: proposal.evidence,
        baseSnapshot: proposal.baseSnapshot,
        proposedRecord: proposal.proposedRecord,
        status: 'pending',
        createdAt,
        updatedAt: createdAt,
      }));
      if (records.length) {
        // Persist the complete analysis as one unit so a storage failure cannot
        // leave only a subset of the review queue visible to the author.
        await storage.batchWrite({
          puts: records.map(record => ({ storeName: 'storyBibleProposals', record })),
        });
      }
      state.lastAnalysisSummary = parsed.summary || ('Analysis complete. ' + records.length + ' reviewable suggestion(s) were created.');
      state.discardedCount = parsed.discarded.length;
      state.notice = records.length
        ? records.length + ' proposal(s) are ready for your review. Existing canon has not been changed.'
        : 'Analysis complete. No evidence-verified proposals were found. Existing canon has not been changed.';
      await refresh();
      return { analysisId, proposals: records, discarded: parsed.discarded };
    } finally {
      state.analyzing = false;
      emit();
    }
  }

  async function markStale(proposal, reason) {
    const stale = { ...proposal, status: 'stale', staleReason: reason, updatedAt: now() };
    await proposalsRepository.put(stale);
    await refresh();
    throw new Error(reason);
  }

  async function approveProposal(proposalId, { confirmedByAuthor = false } = {}) {
    if (!confirmedByAuthor) {
      throw new Error('Explicit author confirmation is required before any AI proposal can change canon.');
    }
    const bookId = library.getActiveBookId();
    if (!bookId || state.book?.id !== bookId) throw new Error('The active book changed. Reopen canon maintenance before approving.');
    const proposal = await proposalsRepository.get(proposalId);
    if (!proposal || proposal.bookId !== bookId || proposal.status !== 'pending') {
      throw new Error('This proposal is no longer pending for the selected book.');
    }
    const sourceChapter = await chapters.get(proposal.sourceChapterId);
    if (!sourceChapter || sourceChapter.bookId !== bookId) {
      await markStale(proposal, 'The source chapter is no longer available in this book. Re-analyse before approving.');
    }
    if (proposal.sourceEditionId !== (sourceChapter.editionId ?? null)) {
      await markStale(proposal, 'The source chapter moved to a different edition after analysis. Re-analyse before approving this proposal.');
    }
    if (proposal.sourceChapterUpdatedAt && sourceChapter.updatedAt !== proposal.sourceChapterUpdatedAt) {
      await markStale(proposal, 'The source manuscript changed after analysis. Re-analyse before approving this proposal.');
    }
    const currentText = chapterText(sourceChapter);
    if (proposal.sourceTextHash && hashText(currentText) !== proposal.sourceTextHash) {
      await markStale(proposal, 'The source manuscript changed after analysis. Re-analyse before approving this proposal.');
    }
    for (const excerpt of proposal.evidence ?? []) {
      if (!currentText.includes(excerpt.quote)) {
        await markStale(proposal, 'The evidence excerpt no longer matches the current manuscript. Re-analyse before approving.');
      }
    }

    const currentEntries = (await storyBible.getAll()).filter(entry => entry.bookId === bookId);
    const target = proposal.targetEntryId
      ? currentEntries.find(entry => entry.id === proposal.targetEntryId)
      : null;
    if (proposal.targetEntryId && (!target || stableStringify(target) !== stableStringify(proposal.baseSnapshot))) {
      await markStale(proposal, 'The target canon record changed after analysis. Re-analyse before approving this proposal.');
    }
    if (!proposal.targetEntryId && proposal.proposedRecord &&
        currentEntries.some(entry => entry.section === proposal.proposedRecord.section &&
          entry.title.toLocaleLowerCase() === proposal.proposedRecord.title.toLocaleLowerCase())) {
      await markStale(proposal, 'A matching Story Bible entry has been created since analysis. Review the existing entry before adding another.');
    }

    const revisionTime = now();
    const updatedProposal = {
      ...proposal,
      status: 'approved',
      decision: proposal.proposedRecord ? 'author-approved-canon-change' : 'author-confirmed-finding',
      decidedAt: revisionTime,
      updatedAt: revisionTime,
    };

    if (!proposal.proposedRecord) {
      await proposalsRepository.put(updatedProposal);
      await refresh();
      return { proposal: updatedProposal, record: null, revision: null };
    }

    const proposed = proposal.proposedRecord;
    const id = target?.id ?? createId(cryptoRef);
    const draft = validateStoryBibleDraft({
      section: proposed.section,
      title: proposed.title,
      description: proposed.description,
      structuredFields: proposed.structuredFields,
      tags: proposed.tags,
      canonStatus: target?.canonStatus ?? 'provisional',
      relationships: proposed.relationships ?? [],
      references: proposed.references ?? [],
      evidence: proposed.evidence ?? [],
    }, currentEntries, { bookId, currentId: id });
    const record = {
      ...(target ?? {}),
      ...draft,
      id,
      bookId,
      createdAt: target?.createdAt ?? revisionTime,
      updatedAt: revisionTime,
      source: 'vihaan-author-approved',
    };
    const revision = {
      id: createId(cryptoRef),
      bookId,
      targetEntryId: id,
      action: target ? 'updated' : 'created',
      beforeSnapshot: target ? structuredClone(target) : null,
      afterSnapshot: structuredClone(record),
      source: 'vihaan-author-approved',
      sourceChapterId: sourceChapter.id,
      sourceChapterTitle: sourceChapter.title,
      proposalId: proposal.id,
      evidence: structuredClone(proposal.evidence),
      createdAt: revisionTime,
    };
    await storage.batchWrite({
      puts: [
        { storeName: 'storyBible', record },
        { storeName: 'storyBibleRevisions', record: revision },
        { storeName: 'storyBibleProposals', record: updatedProposal },
      ],
    });
    await refresh();
    return { proposal: updatedProposal, record, revision };
  }

  async function rejectProposal(proposalId, reason = '') {
    const bookId = library.getActiveBookId();
    if (!bookId || state.book?.id !== bookId) throw new Error('The active book changed. Reopen canon maintenance before rejecting.');
    const proposal = await proposalsRepository.get(proposalId);
    if (!proposal || proposal.bookId !== bookId || proposal.status !== 'pending') {
      throw new Error('This proposal is no longer pending for the selected book.');
    }
    const updated = {
      ...proposal,
      status: 'rejected',
      rejectionNote: clipped(reason, 1000),
      decidedAt: now(),
      updatedAt: now(),
    };
    await proposalsRepository.put(updated);
    await refresh();
    return updated;
  }

  async function revertRevision(revisionId, { confirmedByAuthor = false } = {}) {
    if (!confirmedByAuthor) {
      throw new Error('Explicit author confirmation is required before reverting a canon change.');
    }
    const bookId = library.getActiveBookId();
    if (!bookId || state.book?.id !== bookId) throw new Error('The active book changed. Reopen canon maintenance before reverting.');
    const revision = await revisionsRepository.get(revisionId);
    if (!revision || revision.bookId !== bookId || !['created', 'updated', 'deleted'].includes(revision.action)) {
      throw new Error('This canon revision cannot be reverted.');
    }
    const allRevisions = await revisionsRepository.getAll();
    if (allRevisions.some(item => item.revertsRevisionId === revision.id)) {
      throw new Error('This canon revision has already been reverted.');
    }

    const current = await storyBible.get(revision.targetEntryId);
    if (revision.afterSnapshot) {
      if (!current || stableStringify(current) !== stableStringify(revision.afterSnapshot)) {
        throw new Error('This canon record has changed since the revision. Revert the latest change instead.');
      }
    } else if (current) {
      throw new Error('A canon entry now exists with this ID. The deleted revision cannot be restored safely.');
    }

    const restored = revision.beforeSnapshot
      ? { ...structuredClone(revision.beforeSnapshot), updatedAt: now() }
      : null;
    const time = now();
    const newRevision = {
      id: createId(cryptoRef),
      bookId,
      targetEntryId: revision.targetEntryId,
      action: 'reverted',
      beforeSnapshot: current ? structuredClone(current) : null,
      afterSnapshot: restored ? structuredClone(restored) : null,
      source: 'author-revert',
      revertsRevisionId: revision.id,
      createdAt: time,
    };
    const puts = [{ storeName: 'storyBibleRevisions', record: newRevision }];
    const deletes = [];
    if (restored) {
      puts.push({ storeName: 'storyBible', record: restored });
    } else if (current) {
      // Reverting an AI-created entry removes it from canon. Clean any
      // same-book inbound links in the same transaction and audit those edits.
      const related = (await storyBible.getAll()).filter(entry =>
        entry.bookId === bookId && entry.id !== current.id,
      );
      for (const entry of related) {
        const relationships = (entry.relationships ?? []).filter(link => link.targetId !== current.id);
        if (relationships.length === (entry.relationships ?? []).length) continue;
        const updated = { ...entry, relationships, updatedAt: time };
        puts.push({ storeName: 'storyBible', record: updated });
        puts.push({
          storeName: 'storyBibleRevisions',
          record: {
            id: createId(cryptoRef),
            bookId,
            targetEntryId: entry.id,
            action: 'updated',
            beforeSnapshot: structuredClone(entry),
            afterSnapshot: structuredClone(updated),
            source: 'author-revert-link-cleanup',
            revertsRevisionId: revision.id,
            createdAt: time,
          },
        });
      }
      deletes.push({ storeName: 'storyBible', id: current.id });
    }
    await storage.batchWrite({ puts, deletes });
    await refresh();
    return newRevision;
  }

  async function handleSubmit(event) {
    const form = event.target.closest?.('form[data-module-form="maintenance-analyze"]');
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    try {
      await analyzeChapter(String(data.get('chapterId') ?? ''));
    } catch (error) {
      state.notice = error.message || String(error);
      state.analyzing = false;
      emit();
    }
  }

  async function handleClick(event) {
    const button = event.target.closest?.('[data-maintenance-action]');
    if (!button) return;
    event.preventDefault();
    const action = button.dataset.maintenanceAction;
    try {
      if (action === 'approve') {
        const proposal = await proposalsRepository.get(button.dataset.proposalId);
        if (!proposal) throw new Error('This proposal is no longer available.');
        const message = proposal.proposedRecord
          ? 'Apply this proposed change to the Story Bible? This will create a revision record and can be reverted later.'
          : 'Mark this contradiction or continuity finding as author-confirmed? No canon record will be changed.';
        if (typeof globalThis.confirm !== 'function') throw new Error('This browser cannot confirm author decisions. No canon was changed.');
        if (!globalThis.confirm(message)) return;
        await approveProposal(proposal.id, { confirmedByAuthor: true });
        state.notice = proposal.proposedRecord ? 'Approved. The Story Bible change and its revision were saved.' : 'Finding confirmed. No Story Bible canon was changed.';
        emit();
      } else if (action === 'reject') {
        await rejectProposal(button.dataset.proposalId);
        state.notice = 'Proposal rejected. Existing canon was not changed.';
        emit();
      } else if (action === 'revert') {
        if (typeof globalThis.confirm !== 'function') throw new Error('This browser cannot confirm author decisions. No canon was changed.');
        if (!globalThis.confirm('Revert this canon change? A new history entry will be created.')) return;
        await revertRevision(button.dataset.revisionId, { confirmedByAuthor: true });
        state.notice = 'Canon change reverted. The reversal is recorded in revision history.';
        emit();
      } else if (action === 'retry') {
        await refresh();
      }
    } catch (error) {
      state.notice = error.message || String(error);
      emit();
    }
  }

  const descriptor = Object.freeze({
    id: 'module-09-story-bible-maintenance',
    name: 'Vihaan Story Bible Maintenance',
    version: '1.0.0',
    screens: {
      'story-bible-maintenance': () => renderMaintenance(state, Boolean(vihaan?.assist)),
    },
  });

  return Object.freeze({
    descriptor,
    initialize,
    refresh,
    analyzeChapter,
    approveProposal,
    rejectProposal,
    revertRevision,
    subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
    handleClick,
    handleSubmit,
    get state() {
      return {
        loading: state.loading,
        error: state.error,
        book: state.book ? structuredClone(state.book) : null,
        chapters: state.chapters.map(chapter => ({ id: chapter.id, title: chapter.title, order: chapter.order })),
        selectedChapterId: state.selectedChapterId,
        proposals: state.proposals.map(item => structuredClone(item)),
        revisions: state.revisions.map(item => structuredClone(item)),
        analyzing: state.analyzing,
        notice: state.notice,
        lastAnalysisSummary: state.lastAnalysisSummary,
        discardedCount: state.discardedCount,
      };
    },
    destroy() {
      destroyed = true;
      generation += 1;
      unsubscribeLibrary?.();
      unsubscribeLibrary = null;
      unsubscribeAppState?.();
      unsubscribeAppState = null;
      subscribers.clear();
    },
  });
}

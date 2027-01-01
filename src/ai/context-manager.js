function clipped(value, limit = 1200) {
  const text = String(value ?? '').trim();
  return text.length > limit ? text.slice(0, limit) + '…' : text;
}

function plainManuscript(chapter) {
  const raw = typeof chapter.content === 'string'
    ? chapter.content
    : (chapter.text ?? chapter.body ?? chapter.html ?? '');
  return String(raw)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeFields(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).slice(0, 30).map(([key, item]) => [
    clipped(key, 80), clipped(item, 500),
  ]));
}

function toBibleEntry(entry) {
  return {
    id: entry.id,
    section: clipped(entry.section, 80),
    title: clipped(entry.title, 240),
    description: clipped(entry.description, 1600),
    canonStatus: clipped(entry.canonStatus || 'provisional', 40),
    tags: Array.isArray(entry.tags) ? entry.tags.slice(0, 20).map(tag => clipped(tag, 80)) : [],
    structuredFields: safeFields(entry.structuredFields),
    relationships: Array.isArray(entry.relationships) ? entry.relationships.slice(0, 15).map(link => ({
      targetId: clipped(link.targetId, 200),
      type: clipped(link.type, 100),
    })) : [],
    evidence: Array.isArray(entry.evidence) ? entry.evidence.slice(0, 10).map(item => ({
      claim: clipped(item.claim, 300),
      evidence: clipped(item.evidence, 600),
    })) : [],
    references: Array.isArray(entry.references) ? entry.references.slice(0, 8).map(item => ({
      label: clipped(item.label, 160),
      locator: clipped(item.locator, 240),
      note: clipped(item.note, 400),
    })) : [],
  };
}

export function createContextManager({ storage, library, editionManagement, writing } = {}) {
  if (!storage?.repository) throw new TypeError('Vihaan context requires the Module 02 repository boundary.');

  const books = storage.repository('books');
  const editions = storage.repository('editions');
  const chapters = storage.repository('chapters');
  const storyBible = storage.repository('storyBible');

  function getActiveSelection() {
    const writingState = writing?.state ?? {};
    const activeBookId = library?.getActiveBookId?.() ?? null;
    const activeChapter = writingState.activeChapter ?? null;
    return Object.freeze({
      bookId: activeBookId,
      editionId: editionManagement?.getActiveEditionId?.() ?? writingState.edition?.id ?? null,
      chapterId: activeChapter?.bookId === activeBookId ? activeChapter.id : null,
    });
  }

  async function load({
    bookId = null,
    editionId = null,
    chapterId = null,
    includeChapterContent = true,
    includeStoryBible = true,
    maxChapterCharacters = 10000,
    maxBibleEntries = 80,
  } = {}) {
    const active = getActiveSelection();
    const selectedBookId = bookId ?? active.bookId;
    const selectedEditionId = editionId ?? (selectedBookId === active.bookId ? active.editionId : null);
    const selectedChapterId = chapterId ?? (selectedBookId === active.bookId ? active.chapterId : null);
    if (!selectedBookId) {
      return Object.freeze({
        selection: { bookId: null, editionId: null, chapterId: null },
        book: null, edition: null, chapter: null, storyBible: [], warnings: [],
      });
    }

    const [book, allEditions, allChapters, allEntries] = await Promise.all([
      books.get(selectedBookId),
      editions.getAll(),
      chapters.getAll(),
      includeStoryBible ? storyBible.getAll() : Promise.resolve([]),
    ]);
    if (!book || book.deletedAt) throw new Error('The selected book is no longer available for AI context.');

    const editionIdToUse = selectedEditionId ?? (
      selectedChapterId
        ? allChapters.find(item => item.id === selectedChapterId)?.editionId ?? null
        : book.defaultEditionId ?? null
    );
    let edition = null;
    if (editionIdToUse) {
      edition = allEditions.find(item => item.id === editionIdToUse && item.bookId === selectedBookId) ?? null;
      if (!edition) throw new Error('The selected edition does not belong to this book.');
    }

    let chapter = null;
    const warnings = [];
    if (selectedChapterId) {
      chapter = allChapters.find(item => item.id === selectedChapterId) ?? null;
      if (!chapter || chapter.bookId !== selectedBookId) {
        throw new Error('The selected chapter does not belong to this book.');
      }
      if (edition && chapter.editionId !== edition.id) {
        throw new Error('The selected chapter does not belong to the selected edition.');
      }
      if (!edition && chapter.editionId) {
        edition = allEditions.find(item => item.id === chapter.editionId && item.bookId === selectedBookId) ?? null;
      }
    }

    const bibleRecords = includeStoryBible
      ? allEntries.filter(entry => entry.bookId === selectedBookId)
        .slice(0, Math.max(0, maxBibleEntries))
        .map(toBibleEntry)
      : [];
    if (includeStoryBible && allEntries.some(entry => entry.bookId === selectedBookId) && bibleRecords.length === maxBibleEntries) {
      warnings.push('Story Bible context was limited to the first ' + maxBibleEntries + ' records before relevance ranking.');
    }

    let chapterContext = null;
    if (chapter) {
      const content = includeChapterContent ? plainManuscript(chapter) : '';
      const cap = Math.max(0, Number(maxChapterCharacters) || 0);
      chapterContext = {
        id: chapter.id,
        title: clipped(chapter.title, 240),
        order: Number(chapter.order) || null,
        content: content.length > cap ? content.slice(0, cap) + '…' : content,
        truncated: content.length > cap,
      };
      if (chapterContext.truncated) warnings.push('The chapter manuscript was truncated to fit the context budget.');
    }

    return Object.freeze({
      selection: { bookId: selectedBookId, editionId: edition?.id ?? null, chapterId: chapter?.id ?? null },
      book: {
        id: book.id,
        title: clipped(book.title, 240),
        author: clipped(book.author, 160),
        description: clipped(book.description ?? book.synopsis, 2400),
        genres: Array.isArray(book.genres) ? book.genres.slice(0, 20).map(item => clipped(item, 80)) : [],
      },
      edition: edition ? {
        id: edition.id,
        title: clipped(edition.title, 160),
        language: clipped(edition.language, 100),
        locale: clipped(edition.locale, 40),
      } : null,
      chapter: chapterContext,
      storyBible: bibleRecords,
      warnings,
    });
  }

  return Object.freeze({ getActiveSelection, load });
}

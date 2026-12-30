const DEFAULT_EDITION_NAME = 'Standard Edition';

function getEditions(book) {
  return Array.isArray(book?.editions) ? book.editions : [];
}

function getFirstAvailableEdition(book, excludedId = null) {
  return getEditions(book).find(edition =>
    edition.id !== excludedId && !edition.archivedAt
  ) || null;
}

function syncLegacyChapters(book, edition) {
  book.activeEditionId = edition.id;
  book.chapters = edition.chapters;
  return edition;
}

export function getActiveEdition(book) {
  const editions = getEditions(book);
  const selected = editions.find(edition => edition.id === book?.activeEditionId);
  const fallback = editions.find(edition => edition.id === book?.defaultEditionId && !edition.archivedAt)
    || getFirstAvailableEdition(book)
    || editions[0]
    || null;

  if (!fallback) return null;
  return syncLegacyChapters(book, selected && !selected.archivedAt ? selected : fallback);
}

export function getDefaultEdition(book) {
  const editions = getEditions(book);
  return editions.find(edition => edition.id === book?.defaultEditionId && !edition.archivedAt)
    || getFirstAvailableEdition(book)
    || editions[0]
    || null;
}

export function validateEditionName(book, name, excludedId = null) {
  const normalizedName = String(name || '').trim();

  if (!normalizedName) return 'Enter an edition name.';
  if (normalizedName.length > 80) return 'Edition names must be 80 characters or fewer.';

  const duplicate = getEditions(book).some(edition =>
    edition.id !== excludedId &&
    String(edition.name || '').trim().toLocaleLowerCase() === normalizedName.toLocaleLowerCase()
  );

  return duplicate ? 'An edition with this name already exists.' : '';
}

export function createEdition(book, { name, description = '' }, makeId) {
  const error = validateEditionName(book, name);
  if (error) return { edition: null, error };

  const edition = {
    id: makeId('edition'),
    name: String(name).trim(),
    description: String(description || '').trim(),
    chapters: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  book.editions.push(edition);
  syncLegacyChapters(book, edition);
  return { edition, error: '' };
}

export function renameEdition(book, editionId, { name, description = '' }) {
  const edition = getEditions(book).find(item => item.id === editionId);
  if (!edition) return { edition: null, error: 'Edition not found.' };

  const error = validateEditionName(book, name, editionId);
  if (error) return { edition: null, error };

  edition.name = String(name).trim();
  edition.description = String(description || '').trim();
  edition.updatedAt = new Date().toISOString();
  return { edition, error: '' };
}

export function switchEdition(book, editionId) {
  const edition = getEditions(book).find(item => item.id === editionId);

  if (!edition) return { edition: null, error: 'Edition not found.' };
  if (edition.archivedAt) return { edition: null, error: 'Restore this edition before opening it.' };

  return { edition: syncLegacyChapters(book, edition), error: '' };
}

export function setDefaultEdition(book, editionId) {
  const edition = getEditions(book).find(item => item.id === editionId);

  if (!edition) return { edition: null, error: 'Edition not found.' };
  if (edition.archivedAt) return { edition: null, error: 'An archived edition cannot be the default.' };

  book.defaultEditionId = edition.id;
  return { edition, error: '' };
}

export function archiveEdition(book, editionId) {
  const editions = getEditions(book);
  const edition = editions.find(item => item.id === editionId);

  if (!edition) return { edition: null, error: 'Edition not found.' };
  if (edition.archivedAt) return { edition, error: '' };

  const replacement = getFirstAvailableEdition(book, editionId);
  if (!replacement) return { edition: null, error: 'The final available edition cannot be archived.' };

  edition.archivedAt = new Date().toISOString();

  if (book.defaultEditionId === edition.id) {
    book.defaultEditionId = replacement.id;
  }

  if (book.activeEditionId === edition.id) {
    syncLegacyChapters(book, replacement);
  }

  return { edition, error: '' };
}

export function restoreEdition(book, editionId) {
  const edition = getEditions(book).find(item => item.id === editionId);

  if (!edition) return { edition: null, error: 'Edition not found.' };
  delete edition.archivedAt;
  edition.updatedAt = new Date().toISOString();
  return { edition, error: '' };
}

export function deleteEdition(book, editionId) {
  const editions = getEditions(book);
  const edition = editions.find(item => item.id === editionId);

  if (!edition) return { edition: null, error: 'Edition not found.' };
  if (editions.length <= 1) return { edition: null, error: 'A book must keep at least one edition.' };

  const replacement = getFirstAvailableEdition(book, editionId);
  if (!replacement) return { edition: null, error: 'Restore another edition before deleting this one.' };

  book.editions = editions.filter(item => item.id !== editionId);

  if (book.defaultEditionId === editionId) {
    book.defaultEditionId = replacement.id;
  }

  if (book.activeEditionId === editionId) {
    syncLegacyChapters(book, replacement);
  }

  return { edition, error: '' };
}

export function getEditionSummary(book, plainText = value => String(value || '')) {
  return getEditions(book).map(edition => {
    const chapters = Array.isArray(edition.chapters) ? edition.chapters : [];
    const wordCount = chapters.reduce((total, chapter) => {
      return total + ((plainText(chapter.text || '').match(/\S+/g) || []).length);
    }, 0);

    return {
      id: edition.id,
      name: edition.name || DEFAULT_EDITION_NAME,
      description: edition.description || '',
      archived: Boolean(edition.archivedAt),
      chapterCount: chapters.length,
      wordCount
    };
  });
}

export const BACKUP_FORMAT = 'storyforge-backup';
export const BACKUP_VERSION = 2;

function cloneBook(book) {
  return JSON.parse(JSON.stringify(book));
}

function chapterCollections(book) {
  if (Array.isArray(book.editions) && book.editions.length) {
    return book.editions.map(edition => Array.isArray(edition.chapters) ? edition.chapters : []);
  }

  return [book.chapters || []];
}

function collectChapterIds(books) {
  const ids = new Set();

  books.forEach(book => {
    chapterCollections(book).forEach(chapters => {
      chapters.forEach(chapter => {
        if (chapter?.id) ids.add(chapter.id);
      });
    });
  });

  return ids;
}

export function createBackup(data) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data
  };
}

export function downloadBackup(data) {
  const backup = createBackup(data);
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json'
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = 'storyforge-backup.json';
  anchor.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function validateBackupPayload(payload, validateBook) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  if (payload.format && payload.format !== BACKUP_FORMAT) {
    return null;
  }

  if (
    payload.version !== undefined &&
    (!Number.isInteger(payload.version) ||
      payload.version < 1 ||
      payload.version > BACKUP_VERSION)
  ) {
    return null;
  }

  const books = payload.data?.books || payload.books;

  if (!Array.isArray(books) || !books.every(validateBook)) {
    return null;
  }

  return books;
}

export function remapConflictingIds(incoming, existingBooks, makeId) {
  const usedBookIds = new Set(existingBooks.map(book => book.id));
  const usedChapterIds = collectChapterIds(existingBooks);
  const usedEditionIds = new Set(
    existingBooks.flatMap(book =>
      Array.isArray(book.editions)
        ? book.editions.map(edition => edition.id).filter(Boolean)
        : []
    )
  );

  return incoming.map(source => {
    const book = cloneBook(source);

    if (usedBookIds.has(book.id)) {
      book.id = makeId();
    }

    usedBookIds.add(book.id);

    if (Array.isArray(book.editions)) {
      const editionIdMap = new Map();

      book.editions.forEach(edition => {
        if (!edition.id) return;

        const originalId = edition.id;
        if (usedEditionIds.has(originalId)) {
          edition.id = makeId();
          editionIdMap.set(originalId, edition.id);
        }

        usedEditionIds.add(edition.id);
      });

      if (editionIdMap.has(book.defaultEditionId)) {
        book.defaultEditionId = editionIdMap.get(book.defaultEditionId);
      }
      if (editionIdMap.has(book.activeEditionId)) {
        book.activeEditionId = editionIdMap.get(book.activeEditionId);
      }
    }

    chapterCollections(book).forEach(chapters => {
      chapters.forEach(chapter => {
        if (usedChapterIds.has(chapter.id)) {
          chapter.id = makeId();
        }

        usedChapterIds.add(chapter.id);
      });
    });

    if (Array.isArray(book.editions) && book.editions.length) {
      book.chapters = book.editions[0].chapters || [];
    }

    return book;
  });
}

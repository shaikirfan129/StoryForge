/**
 * Calculate the progress summary shown on a book's overview.
 * This module reads book data only; it never changes saved records.
 */
export function getBookOverviewStats(book, plainText = value => String(value || '')) {
  const editions = Array.isArray(book?.editions) && book.editions.length
    ? book.editions
    : [{ chapters: Array.isArray(book?.chapters) ? book.chapters : [] }];

  const chapters = editions.flatMap(edition =>
    Array.isArray(edition.chapters) ? edition.chapters : []
  );

  const wordCount = chapters.reduce((total, chapter) => {
    const text = plainText(chapter.text || '');
    return total + ((String(text).match(/\\S+/g) || []).length);
  }, 0);

  const bible = book?.bible && typeof book.bible === 'object' ? book.bible : {};
  const bibleSheets = Object.values(bible).filter(value =>
    typeof value === 'string' && value.trim().length > 0
  ).length;

  const plannerItems = Array.isArray(book?.planner?.items) ? book.planner.items : [];
  const completedTasks = plannerItems.filter(item => item.status === 'completed').length;

  return {
    editionCount: editions.length,
    chapterCount: chapters.length,
    wordCount,
    bibleSheetsCompleted: bibleSheets,
    bibleSheetCount: Object.keys(bible).length,
    noteCount: Array.isArray(book?.notes) ? book.notes.length : 0,
    plannerTaskCount: plannerItems.length,
    completedPlannerTaskCount: completedTasks
  };
}

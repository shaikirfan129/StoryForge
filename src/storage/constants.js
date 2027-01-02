export const DATABASE_NAME = 'storyforge-data';
export const DATABASE_VERSION = 6;

export const DATA_STORES = Object.freeze([
  'books',
  'series',
  'chapters',
  'editions',
  'storyBible',
  'storyBibleProposals',
  'storyBibleRevisions',
  'writingSessions',
  'notes',
  'recovery',
  'metadata',
]);

export const BACKUP_STORES = Object.freeze([
  'books',
  'series',
  'chapters',
  'editions',
  'storyBible',
  'storyBibleProposals',
  'storyBibleRevisions',
  'writingSessions',
  'notes',
]);

export const BACKUP_FORMAT = 'storyforge-backup';
export const BACKUP_VERSION = 1;

export const LEGACY_STORAGE_KEYS = Object.freeze([
  'storyforge.library.v1',
  'storyforge.books.v1',
  'storyforge.series.v1',
  'storyforge.chapters.v1',
  'storyforge.editions.v1',
  'storyforge.storyBible.v1',
]);

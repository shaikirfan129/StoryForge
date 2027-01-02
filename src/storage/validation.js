import { BACKUP_FORMAT, BACKUP_STORES, BACKUP_VERSION } from './constants.js';

const REQUIRED_FIELDS = Object.freeze({
  books: ['title'],
  series: ['title'],
  chapters: ['bookId', 'title'],
  editions: ['bookId', 'title'],
  storyBible: ['bookId'],
  storyBibleProposals: ['bookId', 'sourceChapterId', 'kind', 'title', 'status'],
  storyBibleRevisions: ['bookId', 'targetEntryId', 'action'],
  writingSessions: ['bookId', 'editionId', 'chapterId', 'startedAt', 'status'],
  notes: ['title', 'scope', 'type'],
  recovery: [],
});

export function validateRecord(storeName, record) {
  if (!REQUIRED_FIELDS[storeName]) {
    return { valid: false, errors: [`Unknown data store: ${storeName}`] };
  }
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return { valid: false, errors: ['Record must be an object.'] };
  }
  const errors = [];
  if (typeof record.id !== 'string' || record.id.trim() === '') {
    errors.push('Record id must be a non-empty string.');
  } else if (record.id.length > 200) {
    errors.push('Record id must be 200 characters or fewer.');
  }
  for (const field of REQUIRED_FIELDS[storeName]) {
    if (typeof record[field] !== 'string' || record[field].trim() === '') {
      errors.push(`Record requires a non-empty string "${field}".`);
    }
  }
  for (const field of ['createdAt', 'updatedAt']) {
    if (record[field] !== undefined &&
        (typeof record[field] !== 'string' || Number.isNaN(Date.parse(record[field])))) {
      errors.push(`Record field "${field}" must be a valid date string.`);
    }
  }
  if (storeName === 'storyBibleProposals' && !['new-entry', 'update-entry', 'contradiction', 'continuity-error'].includes(record.kind)) {
    errors.push('Story Bible proposal kind is invalid.');
  }
  if (storeName === 'storyBibleProposals' && !['pending', 'approved', 'rejected', 'stale'].includes(record.status)) {
    errors.push('Story Bible proposal status must be pending, approved, rejected or stale.');
  }
  if (storeName === 'storyBibleRevisions' && !['created', 'updated', 'deleted', 'reverted'].includes(record.action)) {
    errors.push('Story Bible revision action must be created, updated, deleted or reverted.');
  }
  if (storeName === 'storyBibleProposals' && record.evidence !== undefined && !Array.isArray(record.evidence)) {
    errors.push('Story Bible proposal evidence must be an array.');
  }
  if (storeName === 'storyBibleRevisions' && record.beforeSnapshot !== undefined && record.beforeSnapshot !== null && (typeof record.beforeSnapshot !== 'object' || Array.isArray(record.beforeSnapshot))) {
    errors.push('Story Bible revision beforeSnapshot must be an object or null.');
  }
  if (storeName === 'storyBibleRevisions' && record.afterSnapshot !== undefined && record.afterSnapshot !== null && (typeof record.afterSnapshot !== 'object' || Array.isArray(record.afterSnapshot))) {
    errors.push('Story Bible revision afterSnapshot must be an object or null.');
  }
  if (storeName === 'notes') {
    if (!['general', 'book'].includes(record.scope)) errors.push('Note scope must be general or book.');
    if (!['general', 'character', 'location', 'plot', 'research'].includes(record.type)) errors.push('Note type is invalid.');
    if (record.scope === 'book' && (typeof record.bookId !== 'string' || !record.bookId.trim())) errors.push('Book-level notes require a bookId.');
    if (record.scope === 'general' && record.bookId != null) errors.push('General notes cannot belong to a book.');
    if (record.content !== undefined && (typeof record.content !== 'string' || record.content.length > 50000)) errors.push('Note content must be a string of 50,000 characters or fewer.');
    if (record.tags !== undefined && (!Array.isArray(record.tags) || record.tags.length > 30 || record.tags.some(tag => typeof tag !== 'string' || tag.length > 40))) errors.push('Note tags are invalid.');
    if (record.pinned !== undefined && typeof record.pinned !== 'boolean') errors.push('Note pinned must be a boolean.');
    if (record.sortOrder !== undefined && !Number.isFinite(Number(record.sortOrder))) errors.push('Note sortOrder must be finite.');
    if (record.links !== undefined) {
      if (!Array.isArray(record.links) || record.links.length > 12) errors.push('Note links must contain at most 12 items.');
      else for (const link of record.links) if (!link || !['chapter', 'storyBible'].includes(link.type) || typeof link.targetId !== 'string' || !link.targetId.trim()) errors.push('Note links must target a chapter or Story Bible entry.');
    }
    if (record.scope === 'general' && Array.isArray(record.links) && record.links.length) errors.push('General notes cannot contain book links.');
  }
  if (storeName === 'writingSessions' && !['active', 'completed', 'interrupted'].includes(record.status)) {
    errors.push('Writing session status must be active, completed or interrupted.');
  }
  if (storeName === 'writingSessions') {
    for (const field of ['wordsAdded', 'wordsRemoved', 'editCount', 'durationSeconds']) {
      if (record[field] !== undefined && (!Number.isFinite(Number(record[field])) || Number(record[field]) < 0)) {
        errors.push('Writing session field "' + field + '" must be a non-negative number.');
      }
    }
    if (record.netWords !== undefined && !Number.isFinite(Number(record.netWords))) {
      errors.push('Writing session field "netWords" must be a finite number.');
    }
    if (record.activityEntries !== undefined) {
      if (!Array.isArray(record.activityEntries)) {
        errors.push('Writing session field "activityEntries" must be an array.');
      } else {
        for (const [index, entry] of record.activityEntries.entries()) {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            errors.push('Writing session activity entry ' + index + ' must be an object.');
            continue;
          }
          if (typeof entry.recordedAt !== 'string' || Number.isNaN(Date.parse(entry.recordedAt))) {
            errors.push('Writing session activity entry ' + index + ' requires a valid recordedAt date.');
          }
          for (const field of ['wordsAdded', 'wordsRemoved']) {
            if (!Number.isFinite(Number(entry[field])) || Number(entry[field]) < 0) {
              errors.push('Writing session activity entry ' + index + ' field "' + field + '" must be a non-negative number.');
            }
          }
        }
      }
    }
  }
  if (storeName === 'books' && record.defaultEditionId !== undefined &&
      (typeof record.defaultEditionId !== 'string' || record.defaultEditionId.trim() === '')) {
    errors.push('Record field "defaultEditionId" must be a non-empty string when supplied.');
  }
  if (storeName === 'chapters' && record.editionId !== undefined &&
      (typeof record.editionId !== 'string' || record.editionId.trim() === '')) {
    errors.push('Record field "editionId" must be a non-empty string when supplied.');
  }
  if (record.seriesId !== undefined &&
      (typeof record.seriesId !== 'string' || record.seriesId.trim() === '')) {
    errors.push('Record field "seriesId" must be a non-empty string when supplied.');
  }
  return { valid: errors.length === 0, errors };
}

export function assertValidRecord(storeName, record) {
  const result = validateRecord(storeName, record);
  if (!result.valid) throw new TypeError(result.errors.join(' '));
  return record;
}

export function validateBackupShape(backup) {
  const errors = [];
  if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
    return { valid: false, errors: ['Backup must be a JSON object.'] };
  }
  if (backup.format !== BACKUP_FORMAT) errors.push('Unrecognised StoryForge backup format.');
  if (backup.version !== BACKUP_VERSION) errors.push(`Unsupported backup version: ${String(backup.version)}.`);
  if (!backup.data || typeof backup.data !== 'object' || Array.isArray(backup.data)) {
    errors.push('Backup data section must be an object.');
  } else {
    for (const storeName of BACKUP_STORES) {
      if (backup.data[storeName] !== undefined && !Array.isArray(backup.data[storeName])) {
        errors.push(`Backup data "${storeName}" must be an array.`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

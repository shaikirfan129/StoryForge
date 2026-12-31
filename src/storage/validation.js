import { BACKUP_FORMAT, BACKUP_STORES, BACKUP_VERSION } from './constants.js';

const REQUIRED_FIELDS = Object.freeze({
  books: ['title'],
  series: ['title'],
  chapters: ['bookId', 'title'],
  editions: ['bookId', 'title'],
  storyBible: ['bookId'],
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

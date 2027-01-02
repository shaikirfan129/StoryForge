import { createId } from '../../storage/idb-utils.js';

const ACTIVE_CHAPTER_KEY = (bookId, editionId) => 'chapters.active:' + bookId + ':' + editionId;
const CONTENT_FIELDS = ['content', 'text', 'body', 'manuscript', 'markdown', 'html', 'plainText'];
const SAVE_DELAY_MS = 450;
const timestamp = () => new Date().toISOString();

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function cleanTitle(value) {
  const title = String(value ?? '').trim();
  if (!title) throw new TypeError('Chapter title is required.');
  if (title.length > 240) throw new TypeError('Chapter titles must be 240 characters or fewer.');
  return title;
}

export function countManuscriptWords(value) {
  const text = String(value ?? '').trim();
  if (!text) return 0;
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
    let count = 0;
    for (const segment of segmenter.segment(text)) {
      if (segment.isWordLike) count += 1;
    }
    return count;
  }
  return (text.match(/[\\p{L}\\p{N}]+(?:['’\\-][\\p{L}\\p{N}]+)*/gu) ?? []).length;
}

export function chapterContentField() {
  // New edits use the canonical field so legacy text/html fields remain available for recovery.
  return 'content';
}

function htmlToText(value) {
  return String(value ?? '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const MAX_CHAPTER_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_CHAPTER_UPLOAD_UNCOMPRESSED_BYTES = 20 * 1024 * 1024;
const CHAPTER_UPLOAD_EXTENSIONS = new Set(['txt', 'md', 'markdown', 'html', 'htm', 'odt']);
const ODT_TEXT_NAMESPACE = 'urn:oasis:names:tc:opendocument:xmlns:text:1.0';
const ODT_MIMETYPE = 'application/vnd.oasis.opendocument.text';

function decodeXmlEntities(value) {
  return String(value ?? '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower === 'amp') return '&';
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    const codePoint = lower.startsWith('#x')
      ? Number.parseInt(lower.slice(2), 16)
      : Number.parseInt(lower.slice(1), 10);
    try {
      return Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    } catch {
      return match;
    }
  });
}

function odtParagraphsWithDom(xml) {
  const documentXml = new DOMParser().parseFromString(xml, 'application/xml');
  if (documentXml.getElementsByTagName('parsererror').length) {
    throw new TypeError('The selected .odt file contains invalid OpenDocument XML.');
  }

  const blocks = Array.from(documentXml.getElementsByTagName('*'))
    .filter(element => element.namespaceURI === ODT_TEXT_NAMESPACE &&
      (element.localName === 'p' || element.localName === 'h'));
  if (!blocks.length) throw new TypeError('The selected .odt file does not contain readable chapter text.');

  function readInlineText(root) {
    let value = '';
    function visit(node) {
      if (node.nodeType === 3 || node.nodeType === 4) {
        value += node.nodeValue ?? '';
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.namespaceURI === ODT_TEXT_NAMESPACE) {
        if (node.localName === 's') {
          const spaces = Number(node.getAttributeNS(ODT_TEXT_NAMESPACE, 'c') || 1);
          value += ' '.repeat(Math.max(1, Math.min(10000, Number.isFinite(spaces) ? spaces : 1)));
          return;
        }
        if (node.localName === 'tab') {
          value += '\t';
          return;
        }
        if (node.localName === 'line-break') {
          value += '\n';
          return;
        }
        if (node.localName === 'soft-page-break') return;
      }
      for (const child of node.childNodes) visit(child);
    }
    for (const child of root.childNodes) visit(child);
    return value;
  }

  return blocks.map(readInlineText).map(value => value.replace(/\r\n?/g, '\n').trim()).filter(Boolean);
}

function odtParagraphsWithoutDom(xml) {
  const tokens = xml.match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<[^>]+>|[^<]+/g) ?? [];
  const stack = [];
  const paragraphs = [];
  let current = null;

  for (const token of tokens) {
    if (token.startsWith('<!--') || token.startsWith('<?')) continue;
    if (token.startsWith('<![CDATA[')) {
      if (current) current.value += token.slice(9, -3);
      continue;
    }
    if (token.startsWith('</')) {
      const match = token.match(/^<\/\s*([A-Za-z_][\w:.-]*)\s*>$/);
      if (!match) throw new TypeError('The selected .odt file contains malformed XML.');
      const qualifiedName = match[1];
      if (stack.pop() !== qualifiedName) throw new TypeError('The selected .odt file contains malformed XML.');
      if (current?.qualifiedName === qualifiedName) {
        paragraphs.push(current.value.replace(/\r\n?/g, '\n').trim());
        current = null;
      }
      continue;
    }
    if (token.startsWith('<')) {
      if (token.startsWith('<!')) throw new TypeError('The selected .odt file contains unsupported XML declarations.');
      const match = token.match(/^<\s*([A-Za-z_][\w:.-]*)\b([\s\S]*?)\/?>$/);
      if (!match) throw new TypeError('The selected .odt file contains malformed XML.');
      const qualifiedName = match[1];
      const localName = qualifiedName.split(':').pop();
      const selfClosing = /\/\s*>$/.test(token);

      if (current && localName === 's') {
        const countMatch = token.match(/(?:^|\s)(?:[\w.-]+:)?c\s*=\s*(["'])(\d+)\1/);
        const spaces = Math.max(1, Math.min(10000, Number(countMatch?.[2] ?? 1)));
        current.value += ' '.repeat(spaces);
      } else if (current && localName === 'tab') {
        current.value += '\t';
      } else if (current && localName === 'line-break') {
        current.value += '\n';
      } else if (localName === 'p' || localName === 'h') {
        if (current) throw new TypeError('The selected .odt file contains nested paragraph markup.');
        current = { qualifiedName, value: '' };
        if (selfClosing) {
          paragraphs.push('');
          current = null;
        }
      }

      if (!selfClosing) stack.push(qualifiedName);
      continue;
    }
    if (current) current.value += decodeXmlEntities(token);
  }

  if (stack.length || current) throw new TypeError('The selected .odt file contains incomplete XML.');
  const content = paragraphs.filter(Boolean);
  if (!content.length) throw new TypeError('The selected .odt file does not contain readable chapter text.');
  return content;
}

function odtXmlToText(xml) {
  const normalizedXml = String(xml ?? '').replace(/^\uFEFF/, '');
  if (!normalizedXml.trim() || /<!DOCTYPE/i.test(normalizedXml)) {
    throw new TypeError('The selected .odt file contains invalid OpenDocument XML.');
  }
  const paragraphs = typeof DOMParser === 'function'
    ? odtParagraphsWithDom(normalizedXml)
    : odtParagraphsWithoutDom(normalizedXml);
  return paragraphs.join('\n\n').trim();
}

async function inflateOdtEntry(compressedBytes) {
  let decompressor;
  try {
    if (typeof DecompressionStream !== 'function') throw new Error('Unavailable');
    decompressor = new DecompressionStream('deflate-raw');
  } catch {
    throw new Error('This browser cannot unpack compressed .odt files. Update to a recent browser and try again.');
  }

  const reader = new Blob([compressedBytes]).stream().pipeThrough(decompressor).getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_CHAPTER_UPLOAD_UNCOMPRESSED_BYTES) {
        await reader.cancel();
        throw new RangeError('The extracted ODT manuscript must be 20 MB or smaller.');
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof RangeError) throw error;
    throw new TypeError('The selected .odt file contains a damaged compressed entry.');
  }

  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

async function readOdtZipEntry(archive, targetName) {
  if (archive.byteLength < 22) throw new TypeError('The selected .odt file is not a valid OpenDocument archive.');
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const minimumOffset = Math.max(0, archive.byteLength - 22 - 0xffff);
  let endRecordOffset = -1;

  for (let offset = archive.byteLength - 22; offset >= minimumOffset; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50 &&
        offset + 22 + view.getUint16(offset + 20, true) === archive.byteLength) {
      endRecordOffset = offset;
      break;
    }
  }
  if (endRecordOffset < 0) throw new TypeError('The selected .odt file is not a valid OpenDocument archive.');

  if (view.getUint16(endRecordOffset + 4, true) !== 0 ||
      view.getUint16(endRecordOffset + 6, true) !== 0 ||
      view.getUint16(endRecordOffset + 8, true) !== view.getUint16(endRecordOffset + 10, true)) {
    throw new TypeError('Multi-disk OpenDocument archives are not supported.');
  }

  const entryCount = view.getUint16(endRecordOffset + 10, true);
  const directorySize = view.getUint32(endRecordOffset + 12, true);
  const directoryOffset = view.getUint32(endRecordOffset + 16, true);
  if (directoryOffset + directorySize > endRecordOffset) {
    throw new TypeError('The selected .odt file has a damaged ZIP directory.');
  }

  let cursor = directoryOffset;
  const decoder = new TextDecoder('utf-8');
  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > archive.byteLength || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new TypeError('The selected .odt file has a damaged ZIP directory.');
    }
    const flags = view.getUint16(cursor + 8, true);
    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const nameStart = cursor + 46;
    const nextEntry = nameStart + nameLength + extraLength + commentLength;
    if (nextEntry > archive.byteLength) throw new TypeError('The selected .odt file has a damaged ZIP directory.');
    const name = decoder.decode(archive.subarray(nameStart, nameStart + nameLength));

    if (name === targetName) {
      if (flags & 0x1) throw new TypeError('Encrypted OpenDocument files are not supported.');
      if (uncompressedSize > MAX_CHAPTER_UPLOAD_UNCOMPRESSED_BYTES) {
        throw new RangeError('The extracted ODT manuscript must be 20 MB or smaller.');
      }
      if (localHeaderOffset + 30 > archive.byteLength ||
          view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        throw new TypeError('The selected .odt file has a damaged local ZIP entry.');
      }
      const localNameLength = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLength = view.getUint16(localHeaderOffset + 28, true);
      const dataOffset = localHeaderOffset + 30 + localNameLength + localExtraLength;
      if (dataOffset + compressedSize > archive.byteLength) {
        throw new TypeError('The selected .odt file has an incomplete ZIP entry.');
      }
      const compressedBytes = archive.subarray(dataOffset, dataOffset + compressedSize);
      let extracted;
      if (compressionMethod === 0) extracted = compressedBytes.slice();
      else if (compressionMethod === 8) extracted = await inflateOdtEntry(compressedBytes);
      else throw new TypeError('The selected .odt file uses an unsupported ZIP compression method.');
      if (extracted.byteLength !== uncompressedSize) {
        throw new TypeError('The selected .odt file contains an incomplete ZIP entry.');
      }
      return extracted;
    }
    cursor = nextEntry;
  }
  return null;
}

async function readOdtUpload(file) {
  const archive = new Uint8Array(await file.arrayBuffer());
  const mimeEntry = await readOdtZipEntry(archive, 'mimetype');
  if (!mimeEntry || new TextDecoder('utf-8', { fatal: true }).decode(mimeEntry).trim() !== ODT_MIMETYPE) {
    throw new TypeError('The selected file is not a valid OpenDocument Text (.odt) document.');
  }
  const contentXml = await readOdtZipEntry(archive, 'content.xml');
  if (!contentXml) throw new TypeError('The selected .odt file is missing its content.xml manuscript.');
  let xml;
  try {
    xml = new TextDecoder('utf-8', { fatal: true }).decode(contentXml);
  } catch {
    throw new TypeError('The selected .odt file contains unreadable text encoding.');
  }
  return odtXmlToText(xml);
}

export async function readChapterUpload(file) {
  if (!file || typeof file.name !== 'string' ||
      (typeof file.text !== 'function' && typeof file.arrayBuffer !== 'function')) {
    throw new TypeError('Choose a readable chapter file.');
  }

  const fileName = file.name.trim();
  const extension = fileName.split('.').pop()?.toLocaleLowerCase() ?? '';
  if (!CHAPTER_UPLOAD_EXTENSIONS.has(extension)) {
    throw new TypeError('Unsupported chapter file. Choose a .txt, .md, .markdown, .html, .htm or .odt file.');
  }
  if (extension === 'odt' && typeof file.arrayBuffer !== 'function') {
    throw new TypeError('Choose a readable OpenDocument (.odt) file.');
  }
  if (extension !== 'odt' && typeof file.text !== 'function') {
    throw new TypeError('Choose a readable text, Markdown or HTML chapter file.');
  }

  const size = Number(file.size);
  if (Number.isFinite(size) && size > MAX_CHAPTER_UPLOAD_BYTES) {
    throw new RangeError('Chapter files must be 5 MB or smaller.');
  }

  let content = extension === 'odt'
    ? await readOdtUpload(file)
    : String(await file.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (extension === 'html' || extension === 'htm') content = htmlToText(content);
  content = content.replace(/\r\n?/g, '\n').trim();
  if (!content) throw new TypeError('The selected chapter file is empty.');

  return Object.freeze({
    fileName: fileName.slice(0, 255),
    content,
    wordCount: countManuscriptWords(content),
  });
}

export function getChapterPlainText(chapter) {
  // Once the canonical field exists, even an empty string is authoritative.
  // This lets an author intentionally clear a legacy manuscript without the
  // preserved legacy field reappearing on the next reload.
  const hasCanonicalContent = typeof chapter?.content === 'string';
  const field = hasCanonicalContent
    ? 'content'
    : CONTENT_FIELDS.find(key => typeof chapter?.[key] === 'string' && chapter[key].trim()) ??
      CONTENT_FIELDS.find(key => typeof chapter?.[key] === 'string') ?? 'content';
  const value = String(chapter?.[field] ?? '');
  return /<\/?[a-z][^>]*>/i.test(value) ? htmlToText(value) : value;
}

export function getChapterContextText(chapter) {
  return getChapterPlainText(chapter).replace(/\s+/g, ' ').trim();
}

export function sortChapterRecords(chapters = []) {
  return [...chapters].sort((left, right) => {
    const a = Number.isFinite(Number(left.order)) ? Number(left.order) : Number.MAX_SAFE_INTEGER;
    const b = Number.isFinite(Number(right.order)) ? Number(right.order) : Number.MAX_SAFE_INTEGER;
    return a - b || String(left.createdAt ?? '').localeCompare(String(right.createdAt ?? '')) ||
      String(left.id).localeCompare(String(right.id));
  });
}

function formatParagraphs(value) {
  const text = String(value ?? '').trim();
  if (!text) return '<p class="writing-reader__empty">This chapter is empty. Switch to Writing Mode to begin.</p>';
  return text.split(/\n{2,}/).map(paragraph =>
    '<p>' + esc(paragraph).replace(/\n/g, '<br>') + '</p>',
  ).join('');
}

function renderHeading(eyebrow, title, description = '') {
  return '<div class="page-heading"><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' +
    esc(title) + '</h1>' + (description ? '<p class="page-description">' + esc(description) + '</p>' : '') + '</div>';
}

function renderBookPicker(state) {
  if (!state.books.length) {
    return renderHeading('MODULE 06 · MANUSCRIPT', 'No book selected.', 'Create a book in Library before opening its chapters.') +
      '<section class="empty-state"><h2>Your library is empty.</h2><p>Each book has its own manuscript and editions.</p>' +
      '<button class="button button--primary" type="button" data-route="library">Open Library</button></section>';
  }
  return [
    renderHeading('MODULE 06 · MANUSCRIPT', 'Choose a book.', 'Select the book whose chapters you want to read or write.'),
    '<section class="book-overview-picker" aria-label="Choose a book for the writing workspace">',
    state.books.map(book =>
      '<button class="book-overview-picker__item" type="button" data-writing-action="open-book" data-book-id="' + esc(book.id) + '">' +
      '<span class="book-overview-picker__cover" aria-hidden="true">✒</span><span><strong>' + esc(book.title) +
      '</strong><small>' + esc(book.author || 'Author not set') + '</small></span><span aria-hidden="true">›</span></button>',
    ).join(''),
    '</section>',
  ].join('');
}

function renderNewChapterForm(state) {
  if (!state.newChapterOpen) return '';
  return [
    '<form class="writing-new-chapter" data-module-form="new-chapter">',
    '<div class="writing-new-chapter__heading"><strong>New chapter</strong><button type="button" class="text-button" data-writing-action="cancel-new">Cancel</button></div>',
    '<label>Chapter title<input name="title" required maxlength="240" value="' + esc(state.newChapterTitle) + '" placeholder="e.g. Chapter One"></label>',
    '<button class="button button--primary" type="submit">Create chapter</button>',
    '</form>',
  ].join('');
}

function renderChapterCard(chapter, index, total) {
  const words = countManuscriptWords(getChapterPlainText(chapter));
  return [
    '<article class="writing-chapter-card" data-chapter-id="' + esc(chapter.id) + '">',
    '<button type="button" class="writing-chapter-card__open" data-writing-action="open-chapter" data-chapter-id="' + esc(chapter.id) + '">',
    '<span class="writing-chapter-card__number">' + String(index + 1).padStart(2, '0') + '</span>',
    '<span class="writing-chapter-card__copy"><strong>' + esc(chapter.title || 'Untitled chapter') + '</strong>',
    '<small>' + words.toLocaleString() + ' words' + (words ? ' · Manuscript saved' : ' · No manuscript yet') + '</small></span>',
    '<span class="writing-chapter-card__chevron" aria-hidden="true">›</span></button>',
    '<div class="writing-chapter-card__order">',
    '<button type="button" class="text-button" data-writing-action="move-up" data-chapter-id="' + esc(chapter.id) + '"' +
      (index === 0 ? ' disabled' : '') + ' aria-label="Move ' + esc(chapter.title) + ' up">↑</button>',
    '<button type="button" class="text-button" data-writing-action="move-down" data-chapter-id="' + esc(chapter.id) + '"' +
      (index === total - 1 ? ' disabled' : '') + ' aria-label="Move ' + esc(chapter.title) + ' down">↓</button>',
    '<button type="button" class="text-button text-button--danger" data-writing-action="delete-chapter" data-chapter-id="' + esc(chapter.id) + '"' +
      ' aria-label="Delete chapter: ' + esc(chapter.title || 'Untitled chapter') + '">Delete</button>',
    '</div></article>',
  ].join('');
}

function renderChapters(state) {
  if (state.loading) {
    return renderHeading('MODULE 06 · MANUSCRIPT', 'Opening chapters…', 'Loading your selected edition.') +
      '<section class="empty-state empty-state--compact"><span class="app-state-spinner" aria-hidden="true"></span><p>Reading saved chapters.</p></section>';
  }
  if (state.error) {
    return renderHeading('MODULE 06 · MANUSCRIPT', 'Chapters unavailable.', 'Your saved manuscript has not been changed.') +
      '<section class="empty-state empty-state--compact"><p>' + esc(state.error) +
      '</p><button class="button button--primary" type="button" data-writing-action="retry">Try again</button></section>';
  }
  if (!state.book) return renderBookPicker(state);
  if (!state.edition) {
    return renderHeading('MODULE 06 · MANUSCRIPT', state.book.title, 'No active edition is available.') +
      '<section class="empty-state"><p>Restore an edition in Edition Management before opening this manuscript.</p>' +
      '<button class="button button--primary" type="button" data-route="editions">Manage editions</button></section>';
  }

  const chapters = state.chapters.filter(chapter => {
    const query = state.searchQuery.trim().toLocaleLowerCase();
    return !query || String(chapter.title ?? '').toLocaleLowerCase().includes(query);
  });
  const totalWords = state.chapters.reduce((sum, chapter) => sum + countManuscriptWords(getChapterPlainText(chapter)), 0);

  return [
    renderHeading('MODULE 06 · MANUSCRIPT', state.book.title + ' · Chapters', 'Read and write the chapters in your active edition.'),
    state.notice ? '<p class="writing-notice" role="status">' + esc(state.notice) + '</p>' : '',
    '<section class="writing-edition-summary"><div><span class="eyebrow">ACTIVE EDITION</span><strong>' + esc(state.edition.title) +
      '</strong><small>' + esc(state.edition.language || state.edition.locale || 'Manuscript edition') + '</small></div>',
    '<button type="button" class="button button--quiet" data-route="editions">Change edition</button></section>',
    '<div class="writing-chapter-toolbar"><div><strong>' + state.chapters.length + ' chapter(s)</strong><span>' + totalWords.toLocaleString() + ' words</span></div>',
    '<button type="button" class="button button--primary" data-writing-action="new">＋ New chapter</button></div>',
    renderNewChapterForm(state),
    '<form class="writing-search" data-module-form="chapter-search"><label class="sr-only" for="writing-chapter-search">Search chapters</label>',
    '<input id="writing-chapter-search" name="query" type="search" value="' + esc(state.searchQuery) + '" placeholder="Search chapter titles">',
    '<button type="submit" class="button button--quiet">Search</button></form>',
    chapters.length ? '<section class="writing-chapter-list" aria-label="Chapters">' +
      chapters.map(chapter => renderChapterCard(chapter, state.chapters.findIndex(item => item.id === chapter.id), state.chapters.length)).join('') + '</section>' :
      '<section class="empty-state empty-state--compact"><span class="empty-state__icon">☷</span><h2>' +
      (state.searchQuery ? 'No matching chapters.' : 'This edition has no chapters yet.') + '</h2><p>' +
      (state.searchQuery ? 'Try another title or clear the search.' : 'Create a chapter when you are ready. Creating an edition does not create an empty chapter automatically.') +
      '</p></section>',
    '<div class="book-overview-footer"><button class="button button--quiet" type="button" data-route="book-overview">Back to Book Overview</button></div>',
  ].join('');
}

function renderChapterReplacementPanel(state) {
  const replacement = state.replacementFile;
  return [
    '<section class="writing-import-panel" aria-label="Replace chapter from file">',
    '<div class="writing-import-panel__heading"><strong>Replace chapter from file</strong>',
    '<p>Upload a .txt, .md, .markdown, .html, .htm or .odt file. This replaces the current manuscript only; the chapter title and position stay the same.</p></div>',
    '<label class="writing-import-panel__picker">Choose chapter file',
    '<input type="file" data-writing-replacement accept=".txt,.md,.markdown,.html,.htm,.odt,text/plain,text/markdown,text/html,application/vnd.oasis.opendocument.text" aria-label="Choose replacement chapter file">',
    '</label>',
    replacement ? [
      '<div class="writing-import-panel__preview" role="region" aria-label="Replacement file preview">',
      '<strong>' + esc(replacement.fileName) + '</strong>',
      '<small>' + replacement.wordCount.toLocaleString() + ' words · ' + replacement.content.length.toLocaleString() + ' characters</small>',
      '<p>' + esc(replacement.content.slice(0, 260)) + (replacement.content.length > 260 ? '…' : '') + '</p>',
      '<div class="writing-import-panel__actions">',
      '<button type="button" class="button button--quiet" data-writing-action="cancel-replacement">Cancel</button>',
      '<button type="button" class="button button--primary" data-writing-action="replace-chapter-from-file">Replace current chapter</button>',
      '</div></div>',
    ].join('') : '',
    '</section>',
  ].join('');
}

function renderEditor(state) {
  if (state.loading) {
    return renderHeading('CHAPTER WORKSPACE', 'Opening chapter…', 'Preparing your manuscript.') +
      '<section class="empty-state empty-state--compact"><span class="app-state-spinner" aria-hidden="true"></span><p>Loading saved chapter text.</p></section>';
  }
  if (state.error) {
    return renderHeading('CHAPTER WORKSPACE', 'Editor unavailable.', 'Your saved manuscript has not been changed.') +
      '<section class="empty-state empty-state--compact"><p>' + esc(state.error) +
      '</p><button class="button button--primary" type="button" data-writing-action="retry">Try again</button></section>';
  }
  if (!state.book) return renderBookPicker(state);
  if (!state.edition) {
    return renderHeading('CHAPTER WORKSPACE', state.book.title, 'No active edition is available.') +
      '<section class="empty-state"><p>Restore an edition before opening this manuscript.</p><button class="button button--primary" type="button" data-route="editions">Manage editions</button></section>';
  }
  if (!state.activeChapter) {
    return renderHeading('CHAPTER WORKSPACE', state.book.title, 'No chapter is selected in ' + state.edition.title + '.') +
      '<section class="empty-state"><span class="empty-state__icon">✎</span><h2>No chapter is open.</h2>' +
      '<p>Create a chapter or select one from this edition.</p><button class="button button--primary" type="button" data-route="chapters">Open chapters</button></section>';
  }

  const words = countManuscriptWords(state.buffer);
  const status = state.saveStatus === 'error' ? state.saveError : (state.dirty ? 'Unsaved changes' : 'Saved');
  const modeLabel = state.mode === 'read' ? 'READING MODE' : 'WRITING MODE';
  const modeControls = state.mode === 'read'
    ? '<button type="button" class="button button--primary" data-writing-action="write">✎ Write</button>'
    : '<button type="button" class="button button--quiet" data-writing-action="read">Reading Mode</button>';

  return [
    '<section class="writing-editor">',
    '<div class="writing-editor__top"><button type="button" class="text-button" data-route="chapters">← Chapters</button>' +
      '<span class="writing-editor__mode">' + modeLabel + '</span>' + modeControls + '</div>',
    '<div class="writing-editor__identity"><p class="eyebrow">' + esc(state.book.title) + ' · ' + esc(state.edition.title) + '</p>',
    state.mode === 'read'
      ? '<h1>' + esc(state.activeChapter.title) + '</h1>'
      : '<form data-module-form="chapter-editor" class="writing-editor__title-form"><label for="writing-chapter-title">Chapter title</label>' +
        '<input id="writing-chapter-title" name="title" required maxlength="240" value="' + esc(state.activeChapter.title) + '">' +
        '<button type="submit" class="text-button">Save title</button></form>',
    '</div>',
    state.notice ? '<p class="writing-notice" role="status">' + esc(state.notice) + '</p>' : '',
    renderChapterReplacementPanel(state),
    state.mode === 'read'
      ? '<article class="writing-reader" aria-label="Chapter reading view"><div class="writing-reader__body">' + formatParagraphs(state.buffer) + '</div></article>'
      : '<label class="writing-editor__manuscript" for="writing-chapter-content">Manuscript</label>' +
        '<textarea id="writing-chapter-content" class="writing-editor__textarea" data-writing-editor spellcheck="true" autocapitalize="sentences" ' +
        'placeholder="Start writing this chapter…">' + esc(state.buffer) + '</textarea>',
    '<div class="writing-editor__footer"><span data-word-count>' + words.toLocaleString() + ' words</span><span data-save-status role="status">' + esc(status) + '</span></div>',
    '</section>',
  ].join('');
}

export function createWritingModule({
  storage,
  library,
  editionManagement,
  activity = null,
  migration = Promise.resolve(),
  cryptoRef = globalThis.crypto,
} = {}) {
  if (!storage?.repository || !storage?.getMetadata || !storage?.setMetadata ||
      !library?.getActiveBookId || !library?.getActiveBook ||
      !editionManagement?.getActiveEditionId || !editionManagement?.registerEditionChangeGuard) {
    throw new TypeError('Writing Modes requires Module 02 storage, Module 03 Library and Module 05 Edition Management.');
  }

  const chaptersRepository = storage.repository('chapters');
  const subscribers = new Set();
  const state = {
    loading: true,
    error: null,
    notice: '',
    book: null,
    books: [],
    edition: null,
    activeBookId: null,
    activeEditionId: null,
    chapters: [],
    activeChapterId: null,
    activeChapter: null,
    replacementFile: null,
    mode: 'read',
    buffer: '',
    bufferRevision: 0,
    dirty: false,
    saveStatus: 'saved',
    saveError: '',
    saveTimer: null,
    saveChain: Promise.resolve(),
    newChapterOpen: false,
    newChapterTitle: '',
    searchQuery: '',
  };

  let initialized = false;
  let destroyed = false;
  let generation = 0;
  let unsubscribeLibrary = null;
  let unsubscribeEdition = null;
  let unregisterEditionGuard = null;
  let rootRef = null;

  function emit() {
    for (const subscriber of subscribers) subscriber();
  }

  function setSaveStatus(message) {
    const element = rootRef?.querySelector?.('[data-save-status]');
    if (element) element.textContent = message;
  }

  function clearSaveTimer() {
    if (state.saveTimer !== null) clearTimeout(state.saveTimer);
    state.saveTimer = null;
  }

  function scheduleSave() {
    clearSaveTimer();
    state.saveTimer = setTimeout(() => {
      state.saveTimer = null;
      void persistBuffer().catch(() => {});
    }, SAVE_DELAY_MS);
  }

  async function persistBuffer() {
    if (!state.dirty || !state.activeChapter || !state.activeBookId || !state.activeEditionId) return;
    const chapterId = state.activeChapterId;
    const bookId = state.activeBookId;
    const editionId = state.activeEditionId;
    const revision = state.bufferRevision;
    const buffer = state.buffer;

    const task = state.saveChain.catch(() => {}).then(async () => {
      const current = await chaptersRepository.get(chapterId);
      if (!current || current.bookId !== bookId || current.editionId !== editionId) {
        throw new Error('The chapter no longer belongs to the active book and edition. Your editor buffer is still available.');
      }
      const field = chapterContentField(current);
      const updated = { ...current, [field]: buffer, wordCount: countManuscriptWords(buffer), updatedAt: timestamp() };
      await chaptersRepository.put(updated);
      try {
        await activity?.recordSavedEdit({
          bookId,
          editionId,
          chapterId,
          chapterTitle: current.title,
          previousContent: getChapterPlainText(current),
          content: buffer,
        });
      } catch (error) {
        activity?.reportError?.(error);
      }
      if (state.activeChapterId === chapterId && state.activeBookId === bookId && state.activeEditionId === editionId) {
        state.activeChapter = updated;
        state.chapters = state.chapters.map(chapter => chapter.id === chapterId ? updated : chapter);
        if (state.bufferRevision === revision) {
          state.dirty = false;
          state.saveStatus = 'saved';
          state.saveError = '';
          setSaveStatus('Saved');
        } else {
          state.dirty = true;
          state.saveStatus = 'unsaved';
          setSaveStatus('Unsaved changes');
        }
      }
      return updated;
    });
    state.saveChain = task;
    state.saveStatus = 'saving';
    state.saveError = '';
    setSaveStatus('Saving…');
    try {
      return await task;
    } catch (error) {
      state.saveStatus = 'error';
      state.saveError = error.message || String(error);
      setSaveStatus(state.saveError);
      throw error;
    }
  }

  async function flushPendingSave() {
    clearSaveTimer();
    while (state.dirty) await persistBuffer();
    await state.saveChain;
    return true;
  }

  async function refresh({ refreshEdition = false } = {}) {
    if (destroyed) return;
    const currentGeneration = ++generation;
    state.loading = true;
    state.error = null;
    emit();

    try {
      if (state.dirty) await flushPendingSave();
      if (currentGeneration !== generation || destroyed) return;
      if (refreshEdition) await editionManagement.refresh?.();
      const bookId = library.getActiveBookId();
      const activeEditionId = bookId ? editionManagement.getActiveEditionId() : null;
      if (state.activeChapterId &&
          (state.activeBookId !== bookId || state.activeEditionId !== activeEditionId)) {
        await activity?.endChapterSession(state.activeChapterId);
      }
      if (!bookId) {
        state.book = null;
        state.edition = null;
        state.activeBookId = null;
        state.activeEditionId = null;
        state.books = library.state.books.filter(book => !book.deletedAt);
        state.chapters = [];
        state.activeChapterId = null;
        state.activeChapter = null;
        state.buffer = '';
        state.mode = 'read';
        state.loading = false;
        emit();
        return;
      }

      const book = await library.getActiveBook();
      const activeEdition = editionManagement.getActiveEdition?.() ?? null;
      if (currentGeneration !== generation || destroyed) return;
      if (!book || book.deletedAt) throw new Error('The selected book is no longer available.');
      if (!activeEditionId || !activeEdition) {
        state.book = book;
        state.edition = null;
        state.activeBookId = bookId;
        state.activeEditionId = null;
        state.chapters = [];
        state.activeChapterId = null;
        state.activeChapter = null;
        state.buffer = '';
        state.loading = false;
        emit();
        return;
      }

      const [allChapters, savedActiveChapterId] = await Promise.all([
        chaptersRepository.getAll(),
        storage.getMetadata(ACTIVE_CHAPTER_KEY(bookId, activeEditionId)).catch(() => null),
      ]);
      if (currentGeneration !== generation || destroyed) return;

      const chapters = sortChapterRecords(allChapters.filter(chapter =>
        chapter.bookId === bookId && chapter.editionId === activeEditionId,
      ));
      const selectedChapter = chapters.find(chapter => chapter.id === savedActiveChapterId) ?? chapters[0] ?? null;
      state.book = book;
      state.edition = activeEdition;
      state.activeBookId = bookId;
      state.activeEditionId = activeEditionId;
      state.books = library.state.books.filter(item => !item.deletedAt);
      state.chapters = chapters;
      state.activeChapterId = selectedChapter?.id ?? null;
      state.activeChapter = selectedChapter;
      state.replacementFile = null;
      state.buffer = selectedChapter ? getChapterPlainText(selectedChapter) : '';
      state.bufferRevision = 0;
      state.dirty = false;
      state.saveStatus = 'saved';
      state.saveError = '';
      state.mode = 'read';
      if (selectedChapter?.id !== savedActiveChapterId) {
        await storage.setMetadata(ACTIVE_CHAPTER_KEY(bookId, activeEditionId), selectedChapter?.id ?? null);
      }
      state.loading = false;
      emit();
    } catch (error) {
      if (currentGeneration !== generation) return;
      state.loading = false;
      state.error = error.message || String(error);
      emit();
    }
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    await Promise.resolve(migration).catch(() => {});
    if (destroyed) return;
    unregisterEditionGuard = editionManagement.registerEditionChangeGuard(flushPendingSave);
    if (!unsubscribeLibrary) unsubscribeLibrary = library.subscribe(() => { void refresh({ refreshEdition: true }); });
    if (!unsubscribeEdition) unsubscribeEdition = editionManagement.subscribe(() => {
      const nextEditionId = editionManagement.getActiveEditionId();
      if (state.activeBookId && nextEditionId && nextEditionId !== state.activeEditionId) void refresh();
    });
    await refresh();
  }

  async function openChapter(chapterId, context = {}) {
    await flushPendingSave();
    if (state.activeChapterId && state.activeChapterId !== chapterId) {
      await activity?.endChapterSession(state.activeChapterId);
    }
    const chapter = state.chapters.find(item => item.id === chapterId);
    if (!chapter) throw new Error('That chapter is not part of the active edition.');
    state.activeChapterId = chapter.id;
    state.activeChapter = chapter;
    state.replacementFile = null;
    state.notice = '';
    state.buffer = getChapterPlainText(chapter);
    state.bufferRevision = 0;
    state.dirty = false;
    state.saveStatus = 'saved';
    state.saveError = '';
    state.mode = 'read';
    await storage.setMetadata(ACTIVE_CHAPTER_KEY(state.activeBookId, state.activeEditionId), chapter.id);
    context.navigation?.navigate('editor');
    emit();
  }

  async function createChapter(input, context = {}) {
    const title = cleanTitle(input.title);
    if (!state.activeBookId || !state.activeEditionId) throw new Error('Select an active book and edition before creating a chapter.');
    const order = state.chapters.reduce((maximum, chapter) => Math.max(maximum, Number(chapter.order) || 0), 0) + 1;
    const now = timestamp();
    const record = {
      id: createId(cryptoRef), bookId: state.activeBookId, editionId: state.activeEditionId,
      title, content: '', wordCount: 0, order, createdAt: now, updatedAt: now,
    };
    await chaptersRepository.put(record);
    state.chapters = sortChapterRecords([...state.chapters, record]);
    state.activeChapter = record;
    state.activeChapterId = record.id;
    state.replacementFile = null;
    state.buffer = '';
    state.bufferRevision = 0;
    state.dirty = false;
    state.mode = 'read';
    state.newChapterOpen = false;
    state.newChapterTitle = '';
    state.notice = 'Chapter created in ' + state.edition.title + '.';
    await storage.setMetadata(ACTIVE_CHAPTER_KEY(state.activeBookId, state.activeEditionId), record.id);
    context.navigation?.navigate('editor');
    emit();
  }

  async function saveChapterTitle(value) {
    await flushPendingSave();
    const title = cleanTitle(value);
    if (!state.activeChapter) throw new Error('Open a chapter before saving its title.');
    const updated = { ...state.activeChapter, title, updatedAt: timestamp() };
    await chaptersRepository.put(updated);
    state.activeChapter = updated;
    state.chapters = state.chapters.map(chapter => chapter.id === updated.id ? updated : chapter);
    state.notice = 'Chapter title saved.';
    emit();
  }

  async function moveChapter(chapterId, offset) {
    await flushPendingSave();
    const index = state.chapters.findIndex(chapter => chapter.id === chapterId);
    const nextIndex = index + offset;
    if (index < 0 || nextIndex < 0 || nextIndex >= state.chapters.length) return;
    const next = [...state.chapters];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    const updated = next.map((chapter, position) => ({ ...chapter, order: position + 1, updatedAt: timestamp() }));
    await Promise.all(updated.map(chapter => chaptersRepository.put(chapter)));
    state.chapters = updated;
    if (state.activeChapterId) state.activeChapter = updated.find(chapter => chapter.id === state.activeChapterId) ?? null;
    state.notice = 'Chapter order saved.';
    emit();
  }

  async function deleteChapter(chapterId) {
    const chapter = state.chapters.find(item => item.id === chapterId);
    if (!chapter || !state.activeBookId || !state.activeEditionId) {
      throw new Error('That chapter is no longer available in the active edition. Refresh the chapter list and try again.');
    }

    const confirmMessage = 'Permanently delete "' + (chapter.title || 'Untitled chapter') +
      '" and its saved manuscript? This cannot be undone.';
    if (typeof globalThis.confirm !== 'function' || !globalThis.confirm(confirmMessage)) return false;

    // Flush pending editor changes so an autosave cannot recreate a chapter
    // after its record has been deleted.
    await flushPendingSave();

    // Re-check ownership immediately before deletion to protect other books
    // and editions if the visible list became stale.
    const stored = await chaptersRepository.get(chapterId);
    if (!stored || stored.bookId !== state.activeBookId || stored.editionId !== state.activeEditionId) {
      throw new Error('That chapter no longer belongs to the active book and edition. Nothing was deleted.');
    }

    await activity?.endChapterSession(chapterId);
    await chaptersRepository.delete(chapterId);
    state.chapters = state.chapters.filter(item => item.id !== chapterId);
    if (state.activeChapterId === chapterId) {
      clearSaveTimer();
      state.activeChapterId = null;
      state.activeChapter = null;
      state.buffer = '';
      state.bufferRevision += 1;
      state.dirty = false;
      state.saveStatus = 'saved';
      state.saveError = '';
      await storage.setMetadata(ACTIVE_CHAPTER_KEY(state.activeBookId, state.activeEditionId), null);
    }
    state.notice = 'Chapter deleted permanently. Other books and editions were not changed.';
    emit();
    return true;
  }

  async function replaceCurrentChapterFromFile() {
    const replacement = state.replacementFile;
    const chapterId = state.activeChapterId;
    const bookId = state.activeBookId;
    const editionId = state.activeEditionId;
    if (!replacement || !chapterId || !bookId || !editionId || !state.activeChapter) {
      throw new Error('Open a chapter and choose a replacement file first.');
    }

    const confirmMessage = 'Replace the manuscript in "' + state.activeChapter.title +
      '" with "' + replacement.fileName + '"? The current text, including unsaved edits, will be replaced. The chapter title, order and book/edition links will stay the same.';
    if (typeof globalThis.confirm !== 'function' || !globalThis.confirm(confirmMessage)) return false;

    // Flush pending edits before intentionally replacing them, then re-check
    // that this record still belongs to the active book and edition.
    await flushPendingSave();
    const stored = await chaptersRepository.get(chapterId);
    if (!stored || stored.bookId !== bookId || stored.editionId !== editionId) {
      throw new Error('This chapter no longer belongs to the active book and edition. Nothing was replaced.');
    }

    // Importing a replacement isn't an editing session. Close this session
    // before applying the externally authored manuscript.
    await activity?.endChapterSession(chapterId);
    const updated = {
      ...stored,
      content: replacement.content,
      wordCount: replacement.wordCount,
      updatedAt: timestamp(),
    };
    await chaptersRepository.put(updated);

    if (state.activeChapterId === chapterId && state.activeBookId === bookId && state.activeEditionId === editionId) {
      clearSaveTimer();
      state.activeChapter = updated;
      state.chapters = state.chapters.map(chapter => chapter.id === chapterId ? updated : chapter);
      state.buffer = replacement.content;
      state.bufferRevision += 1;
      state.dirty = false;
      state.saveStatus = 'saved';
      state.saveError = '';
      state.replacementFile = null;
      state.notice = 'Replaced the manuscript in "' + updated.title + '" from ' + replacement.fileName + '.';
      emit();
    }
    return true;
  }

  async function handleClick(event, context = {}) {
    const button = event.target.closest?.('[data-writing-action]');
    if (!button) return;
    event.preventDefault();
    rootRef = context.root ?? rootRef;
    const action = button.dataset.writingAction;
    const chapterId = button.dataset.chapterId;
    try {
      switch (action) {
        case 'new':
          state.newChapterOpen = true;
          state.newChapterTitle = '';
          emit();
          context.root?.querySelector('[data-module-form="new-chapter"] input[name="title"]')?.focus();
          return;
        case 'cancel-new':
          state.newChapterOpen = false;
          state.newChapterTitle = '';
          emit();
          return;
        case 'open-book':
          if (library.openBook(button.dataset.bookId)) return;
          throw new Error('That book is no longer available in Library.');
        case 'open-chapter':
          await openChapter(chapterId, context);
          return;
        case 'write':
          state.mode = 'write';
          emit();
          context.root?.querySelector('[data-writing-editor]')?.focus();
          return;
        case 'read':
          await flushPendingSave();
          state.mode = 'read';
          emit();
          return;
        case 'retry':
          await refresh({ refreshEdition: true });
          return;
        case 'move-up':
          await moveChapter(chapterId, -1);
          return;
        case 'move-down':
          await moveChapter(chapterId, 1);
          return;
        case 'delete-chapter':
          await deleteChapter(chapterId);
          return;
        case 'cancel-replacement':
          state.replacementFile = null;
          state.notice = '';
          emit();
          return;
        case 'replace-chapter-from-file':
          await replaceCurrentChapterFromFile();
          return;
        default:
          return;
      }
    } catch (error) {
      state.notice = error.message || String(error);
      emit();
    }
  }

  async function handleSubmit(event, context = {}) {
    const form = event.target.closest?.('form[data-module-form]');
    if (!form) return;
    const type = form.dataset.moduleForm;
    event.preventDefault();
    rootRef = context.root ?? rootRef;
    try {
      if (type === 'new-chapter') {
        const data = new FormData(form);
        await createChapter({ title: data.get('title') }, context);
      } else if (type === 'chapter-editor') {
        const data = new FormData(form);
        await saveChapterTitle(data.get('title'));
      } else if (type === 'chapter-search') {
        const data = new FormData(form);
        state.searchQuery = String(data.get('query') ?? '');
        state.notice = '';
        emit();
      }
    } catch (error) {
      state.notice = error.message || String(error);
      emit();
    }
  }

  function handleInput(event, context = {}) {
    const editor = event.target.closest?.('[data-writing-editor]');
    if (!editor) return;
    rootRef = context.root ?? rootRef;
    void activity?.noteInput({
      bookId: state.activeBookId,
      editionId: state.activeEditionId,
      chapterId: state.activeChapterId,
      chapterTitle: state.activeChapter?.title,
      previousContent: getChapterPlainText(state.activeChapter),
    }).catch(error => activity?.reportError?.(error));
    state.buffer = editor.value;
    state.bufferRevision += 1;
    state.dirty = true;
    state.saveStatus = 'unsaved';
    state.saveError = '';
    const wordCount = rootRef?.querySelector?.('[data-word-count]');
    if (wordCount) wordCount.textContent = countManuscriptWords(state.buffer).toLocaleString() + ' words';
    setSaveStatus('Unsaved changes');
    scheduleSave();
  }

  async function handleChange(event, context = {}) {
    const input = event.target.closest?.('input[data-writing-replacement]');
    if (!input) return;
    rootRef = context.root ?? rootRef;
    const file = input.files?.[0];
    if (!file) return;

    try {
      const replacement = await readChapterUpload(file);
      input.value = '';
      state.replacementFile = replacement;
      state.notice = 'File loaded for review. Your existing chapter has not changed yet.';
      emit();
    } catch (error) {
      input.value = '';
      state.notice = error.message || String(error);
      emit();
    }
  }

  async function beforeNavigate() {
    await flushPendingSave();
  }

  const descriptor = Object.freeze({
    id: 'module-06-writing',
    name: 'Reading and Writing Modes',
    version: '1.0.0',
    screens: {
      chapters: () => renderChapters(state),
      editor: () => renderEditor(state),
    },
  });

  return Object.freeze({
    descriptor, initialize, refresh,
    subscribe(callback) { subscribers.add(callback); return () => subscribers.delete(callback); },
    handleClick, handleSubmit, handleInput, handleChange, beforeNavigate, flushPendingSave,
    get state() {
      return {
        loading: state.loading,
        error: state.error,
        book: state.book ? structuredClone(state.book) : null,
        edition: state.edition ? structuredClone(state.edition) : null,
        chapters: state.chapters.map(chapter => structuredClone(chapter)),
        activeChapter: state.activeChapter ? structuredClone(state.activeChapter) : null,
        activeChapterId: state.activeChapterId,
        mode: state.mode,
        dirty: state.dirty,
        saveStatus: state.saveStatus,
      };
    },
    destroy() {
      destroyed = true;
      generation += 1;
      clearSaveTimer();
      unsubscribeLibrary?.();
      unsubscribeEdition?.();
      unregisterEditionGuard?.();
      subscribers.clear();
    },
  });
}

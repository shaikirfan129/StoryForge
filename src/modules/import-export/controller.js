export function initImportExport({
  data,
  $,
  esc,
  sheets,
  extractDocument,
  downloadBackup,
  validateBackupPayload,
  remapConflictingIds,
  validBackupBook,
  normalizeLibrary,
  plainToHtml,
  safeHtml,
  save,
  drawLibrary,
  drawHome,
  openBook,
  uid,
  toast,
  setKind
}) {
  $('exportBtn').onclick = () => downloadBackup(data);
  $('importBtn').onclick = () => $('fileInput').click();

  $('fileInput').onchange = async event => {
    const file = event.target.files?.[0];

    if (!file) return;

    try {
      if (file.name.toLowerCase().endsWith('.json')) {
        await importBackup(file);
        return;
      }

      await importDocument(file);
    } catch (error) {
      alert('Import failed: ' + (error?.message || String(error)));
    } finally {
      event.target.value = '';
    }
  };

  async function importBackup(file) {
    const payload = JSON.parse(await file.text());
    const incoming = validateBackupPayload(payload, validBackupBook);

    if (!incoming) {
      throw new Error(
        'This backup contains invalid or incomplete story data. Nothing was imported. Your existing library has not been changed.'
      );
    }

    if (!confirm('Merge ' + incoming.length + ' validated stories into this library? Existing stories will be kept.')) {
      return;
    }

    const copies = remapConflictingIds(incoming, data.books, uid);
    const normalizedBooks = normalizeLibrary({ books: copies }).books;
    const previousLength = data.books.length;

    data.books.push(...normalizedBooks);

    if (!await save()) {
      data.books.splice(previousLength);
      throw new Error('The stories could not be saved. Your existing library has been kept unchanged.');
    }

    drawLibrary();
    drawHome();
    toast('Imported ' + normalizedBooks.length + ' validated stories');
  }

  async function importDocument(file) {
    const extracted = await extractDocument(file, esc);
    const containsHtml = /<(p|div|h[1-6]|br|ul|ol)\b/i.test(extracted);
    const plainText = containsHtml
      ? new DOMParser().parseFromString(extracted, 'text/html').body.innerText
      : extracted;

    if (!plainText.trim()) {
      throw new Error('No selectable text found. Scanned PDFs need OCR before import.');
    }

    const title = file.name
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim();

    if (!confirm(
      'Import "' + title + '"?\n\nPreview:\n' +
      plainText.slice(0, 1800) +
      '\n\nContinue?'
    )) {
      return;
    }

    const chapters = splitDocumentIntoChapters(plainText, containsHtml, extracted);
    const book = normalizeLibrary({
      books: [{
        id: uid(),
        title,
        author: '',
        synopsis: 'Imported from ' + file.name,
        kind: 'standalone',
        chapters,
        bible: Object.fromEntries(sheets.map(name => [name, ''])),
        sourceName: file.name
      }]
    }).books[0];

    const previousLength = data.books.length;
    data.books.push(book);

    if (!await save()) {
      data.books.splice(previousLength);
      throw new Error('The document could not be saved. Your existing library has been kept unchanged.');
    }

    setKind('standalone');
    drawLibrary();
    openBook(book.id);
    toast('Imported ' + chapters.length + ' chapter(s)');
  }

  function splitDocumentIntoChapters(plainText, containsHtml, extracted) {
    const chapterHeadings = [
      ...plainText.matchAll(
        /(?:^|\n)\s*(chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b[^\n]*)/gim
      )
    ];

    if (chapterHeadings.length <= 1) {
      return [{
        id: uid(),
        title: 'Chapter 1',
        text: containsHtml ? safeHtml(extracted) : plainToHtml(plainText, esc)
      }];
    }

    return chapterHeadings.map((match, index) => {
      const start = match.index + (match[0].startsWith('\n') ? 1 : 0);
      const end = index + 1 < chapterHeadings.length
        ? chapterHeadings[index + 1].index
        : plainText.length;
      const chapterText = plainText.slice(start, end).trim();

      return {
        id: uid(),
        title: match[1].trim(),
        text: plainToHtml(chapterText, esc)
      };
    });
  }
}

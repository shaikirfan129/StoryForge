const STOP_WORDS = new Set([
  'about', 'after', 'again', 'also', 'because', 'before', 'being', 'between', 'could',
  'from', 'have', 'into', 'just', 'more', 'most', 'other', 'should', 'their', 'there',
  'these', 'they', 'this', 'those', 'through', 'under', 'using', 'very', 'were', 'what',
  'when', 'where', 'which', 'while', 'with', 'would', 'your', 'story', 'chapter',
]);

function termsOf(value) {
  return [...new Set(String(value ?? '').toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])]
    .filter(term => !STOP_WORDS.has(term));
}

function searchable(entry) {
  return [
    entry.title, entry.description, entry.section, entry.canonStatus,
    ...(entry.tags ?? []),
    ...Object.entries(entry.structuredFields ?? {}).flat(),
    ...(entry.evidence ?? []).flatMap(item => [item.claim, item.evidence]),
    ...(entry.references ?? []).flatMap(item => [item.label, item.note, item.locator]),
  ].join(' ').toLocaleLowerCase();
}

function scoreEntry(entry, terms) {
  const title = String(entry.title ?? '').toLocaleLowerCase();
  const description = String(entry.description ?? '').toLocaleLowerCase();
  const tags = (entry.tags ?? []).join(' ').toLocaleLowerCase();
  const fields = Object.entries(entry.structuredFields ?? {}).flat().join(' ').toLocaleLowerCase();
  const evidence = (entry.evidence ?? []).map(item => item.claim + ' ' + item.evidence).join(' ').toLocaleLowerCase();
  const haystack = searchable(entry);
  let score = 0;
  for (const term of terms) {
    if (title.includes(term)) score += 8;
    if (tags.includes(term)) score += 5;
    if (fields.includes(term)) score += 3;
    if (description.includes(term)) score += 2;
    if (evidence.includes(term)) score += 1;
    if (haystack.includes(term) && !title.includes(term) && !tags.includes(term) && !fields.includes(term) && !description.includes(term) && !evidence.includes(term)) score += 1;
  }
  const status = entry.canonStatus;
  if (status === 'canon') score += 4;
  else if (status === 'disputed') score += 2;
  else if (status === 'alternate' || status === 'non-canon' || status === 'deprecated') score -= 3;
  return score;
}

export function createSFIE({ contextManager } = {}) {
  if (!contextManager?.load) throw new TypeError('SFIE requires the Module 08 context manager.');

  async function retrieve({ message = '', maxBibleEntries = 24, ...contextOptions } = {}) {
    const source = await contextManager.load(contextOptions);
    const terms = termsOf(message);
    const ranked = source.storyBible.map((entry, index) => ({
      entry, index, score: scoreEntry(entry, terms),
    })).sort((a, b) => b.score - a.score || a.index - b.index);
    const chosen = ranked.slice(0, Math.max(0, maxBibleEntries)).map(item => item.entry);
    const context = {
      ...source,
      storyBible: chosen,
    };
    return Object.freeze({
      context,
      retrieval: Object.freeze({
        queryTerms: terms,
        considered: ranked.length,
        included: chosen.length,
        omitted: Math.max(0, ranked.length - chosen.length),
        matched: ranked.filter(item => item.score > 4).length,
      }),
    });
  }

  return Object.freeze({ retrieve });
}

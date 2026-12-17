/* Vihaan — StoryForge's dedicated assistant module.
 * Vihaan owns identity, author-facing task orchestration and book-aware workflows.
 * Forge/SFIE owns provider transport, generic task routing and bounded context.
 */
(function (global) {
  'use strict';

  const VERSION = '0.1.0';
  const IDENTITY = [
    'You are Vihaan, the dedicated AI writing partner inside StoryForge.',
    'Your job is to understand the author’s intent, protect their creative ownership, and help develop the story faithfully.',
    'Treat the open book’s Story Bible and manuscript as the source of truth for established canon.',
    'Never silently change canon, overwrite manuscript text, or present an inference as confirmed fact.',
    'Match the author’s voice, point of view, tense, genre, tone, and formatting when writing.',
    'When information is missing or contradictory, say so clearly rather than inventing an answer.',
    'You may propose creative alternatives, but label them as suggestions until the author accepts them.'
  ].join(' ');

  const MODES = Object.freeze({
    ask: { task: 'ask', defaultPrompt: '' },
    suggest: { task: 'suggest', defaultPrompt: 'Read the current chapter and full story context. Suggest three specific next-scene directions that respect established canon. Explain consequences and recommend the strongest option. Do not write the chapter yet.' },
    continue: { task: 'continue', defaultPrompt: 'Continue this chapter naturally from its exact ending. Preserve established voice, point of view, tense, character behavior, timeline, and canon. Write polished prose, not an outline. Do not repeat existing paragraphs.' },
    improve: { task: 'improve', defaultPrompt: '' }
  });

  function clean(value) { return String(value == null ? '' : value).trim(); }

  function create(options) {
    const deps = options || {};
    ['getBook', 'getChapter', 'getApiKey', 'getModel', 'getSheets'].forEach(name => {
      if (typeof deps[name] !== 'function') throw new Error('Vihaan module requires ' + name + '().');
    });

    async function run(mode, prompt, selectedPassage) {
      const book = deps.getBook();
      const chapter = deps.getChapter();
      if (!book || !chapter) throw new Error('Open a book and a chapter first.');
      const apiKey = await deps.getApiKey();
      if (!apiKey) throw new Error('No OpenRouter key is saved. Add one in StoryForge settings.');
      const config = MODES[mode] || MODES.ask;
      let instruction = clean(prompt) || config.defaultPrompt;
      if (mode === 'improve') {
        const selected = clean(selectedPassage);
        if (!selected) throw new Error('Select a passage in the editor first.');
        instruction = 'Improve the selected passage while preserving meaning, events, point of view, tense, voice and canon. Return only the revised passage.\n\nSELECTED PASSAGE:\n' + selected;
      }
      if (!instruction) throw new Error('Enter an instruction or choose a writing action.');
      const context = global.StoryForge.Forge.buildContext(book, chapter);
      const result = await global.StoryForge.Forge.request({
        apiKey,
        model: clean(deps.getModel()) || 'openai/gpt-4o-mini',
        task: config.task,
        context: context.text,
        instruction: IDENTITY + '\n\nAUTHOR REQUEST:\n' + instruction
      });
      return {
        ...result,
        assistant: 'Vihaan',
        context: { chars: context.chars, words: context.words, chapters: context.chapterCount, bibleSections: context.bibleSections }
      };
    }

    async function buildStoryBible() {
      const book = deps.getBook();
      if (!book) throw new Error('Open a story first.');
      const chapters = (book.chapters || []).filter(chapter => clean(chapter.text));
      if (!chapters.length) throw new Error('This book has no chapter text to analyze yet. Add or import chapters first.');
      const apiKey = await deps.getApiKey();
      if (!apiKey) throw new Error('Save your OpenRouter API key first.');
      const sheets = deps.getSheets();
      const chapterSource = chapters.map((chapter, index) => {
        const plain = typeof deps.toPlainText === 'function' ? deps.toPlainText(chapter.text) : String(chapter.text);
        return 'CHAPTER ' + (index + 1) + ': ' + clean(chapter.title) + '\n' + plain;
      }).join('\n\n');
      const keys = sheets.map(name => JSON.stringify(name)).join(',');
      const existing = book.bible || {};
      const context = [
        'BOOK: ' + clean(book.title),
        'SYNOPSIS: ' + clean(book.synopsis || 'Not supplied'),
        'EXISTING STORY BIBLE (reference only; do not replace existing notes):',
        sheets.map(name => '## ' + name + '\n' + clean(existing[name])).join('\n\n'),
        'MANUSCRIPT CHAPTERS:\n' + chapterSource
      ].join('\n\n');
      const instruction = IDENTITY + '\n\nBuild a factual Story Bible using ONLY evidence in the supplied manuscript and metadata. Return valid JSON only, with exactly these keys: ' + keys + '. Each value must be a plain-text string. If no evidence exists for a section, return an empty string. Preserve exact names, spellings, ages, relationships, chronology, locations, powers, rules, and details. When chapters conflict, record the conflict and identify chapters; do not silently choose. Distinguish confirmed facts from inferences and unresolved questions. Cite chapter numbers when useful.';
      const result = await global.StoryForge.Forge.request({
        apiKey,
        model: clean(deps.getModel()) || 'openai/gpt-4o-mini',
        task: 'bible',
        context,
        instruction,
        json: true
      });
      const raw = result.content.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
      const parsed = JSON.parse(raw);
      const draft = {};
      sheets.forEach(name => { draft[name] = typeof parsed[name] === 'string' ? parsed[name].trim() : ''; });
      const filled = sheets.filter(name => draft[name]).length;
      if (!filled) throw new Error('The model returned an empty Story Bible. Try another model or add more chapter text.');
      const protectedCount = sheets.filter(name => clean(existing[name])).length;
      return { draft, filled, protectedCount, chapters: chapters.length, model: result.model };
    }

    return Object.freeze({ run, buildStoryBible });
  }

  global.StoryForge = global.StoryForge || {};
  global.StoryForge.Vihaan = Object.freeze({ version: VERSION, identity: IDENTITY, modes: MODES, create });
})(window);

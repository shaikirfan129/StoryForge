/* Provider-independent narration queue and playback state. */
(function (global) {
  'use strict';

  function splitText(text, maxLength = 220, maxSentencesPerChunk = Infinity) {
    const source = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!source) return [];
    let sentences;
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      sentences = Array.from(new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(source), part => part.segment.trim()).filter(Boolean);
    } else {
      sentences = (source.match(/[^.!?。！？\n]+[.!?。！？]?|[^\n]+/g) || []).map(x => x.trim()).filter(Boolean);
    }
    const chunks = [];
    let current = '';
    let sentenceCount = 0;
    for (const sentence of sentences) {
      const units = [];
      if (Array.from(sentence).length > maxLength) {
        let part = '';
        for (const character of Array.from(sentence)) {
          if (Array.from(part).length >= maxLength) { units.push(part); part = ''; }
          part += character;
        }
        if (part) units.push(part);
      } else units.push(sentence);
      for (const unit of units) {
        const candidate = current ? current + ' ' + unit : unit;
        if (current && (Array.from(candidate).length > maxLength || sentenceCount >= maxSentencesPerChunk)) {
          chunks.push(current);
          current = unit;
          sentenceCount = 1;
        } else {
          current = candidate;
          if (unit === units[0]) sentenceCount++;
        }
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  class NarrationController {
    constructor(engine, onState = () => {}) {
      this.engine = engine;
      this.onState = onState;
      this.chunks = [];
      this.index = 0;
      this.token = 0;
      this.active = false;
      this.paused = false;
      this.options = { rate: 1, voice: null };
    }
    state(extra = {}) {
      this.onState({ active: this.active, paused: this.paused, index: this.index,
        total: this.chunks.length, ...extra });
    }
    async play(text, options = {}) {
      if (this.active && this.paused) { this.resume(); return; }
      this.stop(false);
      this.options = { ...this.options, ...options };
      this.chunks = this.engine.id === 'kokoro-local' ? splitText(text, 220, 1) : splitText(text, 220);
      this.index = 0;
      if (!this.chunks.length) { this.state({ status: 'empty' }); return; }
      this.active = true;
      this.paused = false;
      const token = ++this.token;
      this.state({ status: 'starting' });
      for (; this.index < this.chunks.length; this.index++) {
        if (token !== this.token || !this.active) return;
        this.state({ status: this.engine.id === 'kokoro-local' ? 'generating' : 'speaking', text: this.chunks[this.index] });
        try {
          await this.engine.speak(this.chunks[this.index], this.options);
        } catch (error) {
          if (token !== this.token || error?.name === 'AbortError') return;
          this.active = false;
          this.paused = false;
          this.state({ status: 'error', error });
          return;
        }
      }
      if (token === this.token) {
        this.active = false;
        this.paused = false;
        this.state({ status: 'finished' });
      }
    }
    pause() {
      if (!this.active || this.paused) return;
      this.engine.pause();
      this.paused = true;
      this.state({ status: 'paused' });
    }
    resume() {
      if (!this.active || !this.paused) return;
      this.engine.resume();
      this.paused = false;
      this.state({ status: 'speaking' });
    }
    stop(notify = true) {
      this.token++;
      this.engine.cancel();
      this.active = false;
      this.paused = false;
      this.chunks = [];
      this.index = 0;
      if (notify) this.state({ status: 'stopped' });
    }
    restartCurrent(options = {}) {
      if (!this.active) return;
      const remaining = this.chunks.slice(this.index).join(' ');
      this.stop(false);
      this.play(remaining, { ...this.options, ...options });
    }
    voices() { return this.engine.getVoices ? this.engine.getVoices() : []; }
  }

  global.StoryForgeNarration = { NarrationController, splitText };
})(window);

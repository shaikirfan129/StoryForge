/* StoryForge TTS adapter contract and browser SpeechSynthesis provider. */
(function (global) {
  'use strict';

  function createBrowserSpeechEngine() {
    if (!('speechSynthesis' in global) || !('SpeechSynthesisUtterance' in global)) {
      throw new Error('This browser does not provide SpeechSynthesis.');
    }
    const synth = global.speechSynthesis;
    return {
      id: 'browser-speech',
      label: 'Device voices',
      capabilities: { pause: true, resume: true, cancel: true, wordTiming: false, offline: 'device-dependent' },
      getVoices() { return synth.getVoices(); },
      speak(text, options = {}) {
        return new Promise((resolve, reject) => {
          const utterance = new SpeechSynthesisUtterance(text);
          if (options.voice) utterance.voice = options.voice;
          utterance.rate = options.rate || 1;
          utterance.onstart = () => options.onstart?.();
          utterance.onend = () => { options.onend?.(); resolve(); };
          utterance.onerror = event => {
            if (event.error === 'canceled' || event.error === 'interrupted') {
              const error = new Error(event.error);
              error.name = 'AbortError';
              reject(error);
              return;
            }
            const error = new Error(event.error || 'Speech synthesis failed.');
            options.onerror?.(error);
            reject(error);
          };
          synth.speak(utterance);
        });
      },
      pause() { synth.pause(); },
      resume() { synth.resume(); },
      cancel() { synth.cancel(); }
    };
  }

  global.StoryForgeTTS = global.StoryForgeTTS || {};
  global.StoryForgeTTS.createBrowserSpeechEngine = createBrowserSpeechEngine;
})(window);

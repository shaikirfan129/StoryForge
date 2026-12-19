/* StoryForge Chapter Audio Reader — UI adapter for the modular narration engine. */
(function (global) {
  'use strict';

  function init({ getHtml, saveChapter, plainText }) {
    const $ = id => document.getElementById(id);
    const status = $('audioStatus');
    const voiceSelect = $('audioVoice');
    const rateSelect = $('audioRate');
    if (!global.StoryForgeTTS || !global.StoryForgeNarration) {
      status.textContent = 'Narration modules did not load. Refresh the app and try again.';
      return { stop() {} };
    }

    let voices = [];
    let controller;
    try {
      const engine = global.StoryForgeTTS.createBrowserSpeechEngine();
      controller = new global.StoryForgeNarration.NarrationController(engine, state => {
        const labels = {
          starting: 'Preparing chapter audio…',
          speaking: 'Reading · ' + (state.index + 1) + ' of ' + state.total + ' parts',
          paused: 'Paused. Tap Play to resume.',
          stopped: 'Playback stopped.',
          finished: 'Finished reading this chapter.',
          empty: 'This chapter is empty. Add some text first.',
          error: 'Audio playback error: ' + (state.error?.message || 'unknown error') + '. Try another device voice.'
        };
        status.textContent = labels[state.status] || 'Ready to read this chapter aloud.';
        $('audioPlay').disabled = state.active && !state.paused;
        $('audioPause').disabled = !state.active || state.paused;
        $('audioStop').disabled = !state.active;
      });
    } catch (error) {
      status.textContent = error.message || 'Speech synthesis is unavailable in this browser.';
      $('audioPlay').disabled = true;
      $('audioPause').disabled = true;
      $('audioStop').disabled = true;
      return { stop() {} };
    }

    function refreshVoices() {
      const previous = voiceSelect.value;
      voices = controller.voices();
      voiceSelect.replaceChildren();
      const preferred = voices.filter(voice => /^en(-|$)/i.test(voice.lang));
      (preferred.length ? preferred : voices).forEach(voice => {
        const option = document.createElement('option');
        option.value = String(voices.indexOf(voice));
        option.textContent = voice.name + ' (' + voice.lang + ')' + (voice.default ? ' · default' : '');
        voiceSelect.appendChild(option);
      });
      if (previous && Array.from(voiceSelect.options).some(option => option.value === previous)) {
        voiceSelect.value = previous;
      }
      if (!voices.length) status.textContent = 'Waiting for device voices…';
    }

    function selectedVoice() {
      const index = Number(voiceSelect.value);
      return Number.isInteger(index) ? voices[index] || null : null;
    }

    $('audioPlay').onclick = () => {
      const text = plainText(getHtml());
      if (!text.trim()) {
        status.textContent = 'This chapter is empty. Add some text first.';
        return;
      }
      saveChapter();
      controller.play(text, {
        voice: selectedVoice(),
        rate: Number(rateSelect.value) || 1
      });
    };
    $('audioPause').onclick = () => controller.pause();
    $('audioStop').onclick = () => controller.stop();
    rateSelect.onchange = () => controller.restartCurrent({ rate: Number(rateSelect.value) || 1 });
    voiceSelect.onchange = () => controller.restartCurrent({ voice: selectedVoice() });

    refreshVoices();
    if ('speechSynthesis' in global) global.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    if ('speechSynthesis' in global) global.speechSynthesis.onvoiceschanged = refreshVoices;

    return {
      stop(message) {
        controller.stop();
        if (message) status.textContent = message;
      }
    };
  }

  global.StoryForgeChapterAudio = { init };
})(window);

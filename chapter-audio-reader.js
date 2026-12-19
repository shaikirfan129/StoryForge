/* StoryForge Chapter Audio Reader — selectable local Kokoro and device TTS providers. */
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

    const reader = $('audioReader');
    const providerLabel = document.createElement('label');
    providerLabel.className = 'small';
    providerLabel.htmlFor = 'audioProvider';
    providerLabel.textContent = 'Engine';
    const providerSelect = document.createElement('select');
    providerSelect.id = 'audioProvider';
    providerSelect.setAttribute('aria-label', 'Narration engine');
    providerSelect.style.width = '100%';
    providerSelect.style.marginTop = '8px';
    providerSelect.innerHTML = '<option value="device">Device speech (instant)</option><option value="kokoro">Kokoro neural voice (local)</option><option value="kitten">KittenTTS Nano (local · small)</option>';
    const firstRow = reader.querySelector('.actions');
    reader.insertBefore(providerSelect, firstRow);
    reader.insertBefore(providerLabel, providerSelect);

    let voices = [];
    let engine;
    let controller;
    let selectedProvider = 'device';

    function stateChanged(state) {
      const labels = {
        starting: selectedProvider === 'kokoro' && !engine.isLoaded?.() ? 'Loading Kokoro model and preparing chapter audio…' : 'Preparing chapter audio…',
        speaking: 'Reading · ' + (state.index + 1) + ' of ' + state.total + ' parts',
        generating: 'Generating audio · part ' + (state.index + 1) + ' of ' + state.total + '…',
        paused: 'Paused. Tap Play to resume.',
        stopped: 'Playback stopped.',
        finished: 'Finished reading this chapter.',
        empty: 'This chapter is empty. Add some text first.',
        error: 'Audio playback error: ' + (state.error?.message || 'unknown error') + '.'
      };
      status.textContent = labels[state.status] || 'Ready to read this chapter aloud.';
      $('audioPlay').disabled = state.active && !state.paused;
      $('audioPause').disabled = !state.active || state.paused;
      $('audioStop').disabled = !state.active;
    }

    function refreshVoices() {
      const previous = voiceSelect.value;
      voices = controller ? controller.voices() : [];
      voiceSelect.replaceChildren();
      const preferred = voices.filter(voice => /^en(-|$)/i.test(voice.lang || ''));
      (preferred.length ? preferred : voices).forEach((voice, index) => {
        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = voice.name + ' (' + voice.lang + ')' + (selectedProvider === 'device' && voice.default ? ' · default' : '');
        voiceSelect.appendChild(option);
      });
      if (previous && Array.from(voiceSelect.options).some(option => option.value === previous)) voiceSelect.value = previous;
      if (!voices.length) status.textContent = selectedProvider === 'kokoro' ? 'Kokoro voice list is unavailable.' : 'Waiting for device voices…';
    }

    function selectedVoice() {
      const index = Number(voiceSelect.value);
      return Number.isInteger(index) ? voices[index] || null : null;
    }

    function chooseEngine(provider) {
      if (controller) controller.stop();
      selectedProvider = provider;
      if (provider === 'kitten') {\n        if (!global.StoryForgeTTS.createKittenEngine) { status.textContent = 'KittenTTS module did not load. Refresh the app.'; return; }\n        engine = global.StoryForgeTTS.createKittenEngine(message => { status.textContent = message; });\n      } else if (provider === 'kokoro') {
        if (!global.StoryForgeTTS.createKokoroEngine) {
          status.textContent = 'Kokoro module did not load. Refresh the app.';
          return;
        }
        engine = global.StoryForgeTTS.createKokoroEngine(message => { status.textContent = message; });
      } else {
        engine = global.StoryForgeTTS.createBrowserSpeechEngine();
      }
      controller = new global.StoryForgeNarration.NarrationController(engine, stateChanged);
      refreshVoices();
      if (provider === 'kokoro') status.textContent = 'Kokoro runs on this device after its model is downloaded. First startup needs internet and storage.';
      else status.textContent = 'Ready to read using voices installed on this device.';
    }

    $('audioPlay').onclick = async () => {
      const text = plainText(getHtml());
      if (!text.trim()) {
        status.textContent = 'This chapter is empty. Add some text first.';
        return;
      }
      saveChapter();
      if (selectedProvider === 'kokoro' || selectedProvider === 'kitten') {
        $('audioPlay').disabled = true;
        try { await engine.load(); }
        catch (error) {
          status.textContent = 'Kokoro could not load: ' + (error?.message || String(error)) + '. Switch to Device speech or retry.';
          $('audioPlay').disabled = false;
          return;
        }
      }
      controller.play(text, { voice: selectedVoice(), rate: Number(rateSelect.value) || 1 });
    };
    $('audioPause').onclick = () => controller.pause();
    $('audioStop').onclick = () => controller.stop();
    providerSelect.onchange = () => chooseEngine(providerSelect.value);
    rateSelect.onchange = () => controller.restartCurrent({ rate: Number(rateSelect.value) || 1 });
    voiceSelect.onchange = () => controller.restartCurrent({ voice: selectedVoice() });

    chooseEngine('device');
    if ('speechSynthesis' in global) global.speechSynthesis.addEventListener?.('voiceschanged', () => {
      if (selectedProvider === 'device') refreshVoices();
    });
    if ('speechSynthesis' in global) global.speechSynthesis.onvoiceschanged = () => {
      if (selectedProvider === 'device') refreshVoices();
    };

    return {
      stop(message) {
        controller?.stop();
        if (message) status.textContent = message;
      }
    };
  }

  global.StoryForgeChapterAudio = { init };
})(window);

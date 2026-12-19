/* Local Kokoro-82M provider for StoryForge.
 * Model weights are downloaded from Hugging Face on first use and run in-browser.
 */
(function (global) {
  'use strict';

  const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
  const MODULE_URL = 'https://esm.sh/kokoro-js@1.2.1';
  const VOICES = [
    { id: 'af_heart', name: 'Heart', lang: 'en-US' },
    { id: 'af_bella', name: 'Bella', lang: 'en-US' },
    { id: 'af_nicole', name: 'Nicole', lang: 'en-US' },
    { id: 'af_sarah', name: 'Sarah', lang: 'en-US' },
    { id: 'af_sky', name: 'Sky', lang: 'en-US' },
    { id: 'am_fenrir', name: 'Fenrir', lang: 'en-US' },
    { id: 'am_michael', name: 'Michael', lang: 'en-US' },
    { id: 'bf_emma', name: 'Emma', lang: 'en-GB' },
    { id: 'bf_isabella', name: 'Isabella', lang: 'en-GB' },
    { id: 'bm_george', name: 'George', lang: 'en-GB' }
  ];

  function createKokoroEngine(onStatus = () => {}) {
    let ttsPromise = null;
    let audioContext = null;
    let activeSource = null;
    let activeReject = null;
    let paused = false;

    function status(message) { onStatus(message); }

    async function load() {
      if (!ttsPromise) {
        ttsPromise = (async () => {
          status('Downloading Kokoro speech engine…');
          const module = await import(MODULE_URL);
          if (!module.KokoroTTS) throw new Error('Kokoro library loaded without its TTS API.');
          status('Loading Kokoro model (first use can take a while)…');
          const device = global.navigator?.gpu ? 'webgpu' : 'wasm';
          const dtype = device === 'webgpu' ? 'fp32' : 'q8';
          const model = await module.KokoroTTS.from_pretrained(MODEL_ID, {
            dtype,
            device,
            progress_callback: event => {
              if (event?.status === 'progress') {
                const percent = Number.isFinite(event.progress) ? Math.round(event.progress) : null;
                status(percent === null ? 'Downloading Kokoro model…' : 'Downloading Kokoro model… ' + percent + '%');
              }
            }
          });
          status('Kokoro is ready.');
          return model;
        })().catch(error => {
          ttsPromise = null;
          throw error;
        });
      }
      return ttsPromise;
    }

    function context() {
      const AudioContextClass = global.AudioContext || global.webkitAudioContext;
      if (!AudioContextClass) throw new Error('Web Audio is not available in this browser.');
      if (!audioContext) audioContext = new AudioContextClass();
      return audioContext;
    }

    function cancel() {
      if (activeSource) {
        try { activeSource.stop(); } catch (_) {}
        activeSource = null;
      }
      if (activeReject) {
        const reject = activeReject;
        activeReject = null;
        const error = new Error('Playback cancelled');
        error.name = 'AbortError';
        reject(error);
      }
      paused = false;
    }

    return {
      id: 'kokoro-local',
      label: 'Kokoro (local neural voice)',
      capabilities: { pause: true, resume: true, cancel: true, wordTiming: false, offline: 'after-model-download' },
      getVoices() { return VOICES.slice(); },
      async load() { await load(); },
      isLoaded() { return !!ttsPromise; },
      async speak(text, options = {}) {
        cancel();
        const model = await load();
        const audio = await model.generate(text, {
          voice: options.voice?.id || 'af_heart',
          speed: Math.min(2, Math.max(0.5, Number(options.rate) || 1))
        });
        const ctx = context();
        if (ctx.state === 'suspended') await ctx.resume();
        const samples = audio.audio;
        const sampleRate = audio.sampling_rate;
        if (!samples || !sampleRate) throw new Error('Kokoro returned an unsupported audio buffer.');
        const buffer = ctx.createBuffer(1, samples.length, sampleRate);
        buffer.copyToChannel(Float32Array.from(samples), 0);
        return new Promise((resolve, reject) => {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(ctx.destination);
          activeSource = source;
          activeReject = reject;
          source.onended = () => {
            if (activeSource !== source) return;
            activeSource = null;
            activeReject = null;
            paused = false;
            resolve();
          };
          source.start();
        });
      },
      pause() {
        if (!activeSource || paused || !audioContext) return;
        paused = true;
        audioContext.suspend();
      },
      resume() {
        if (!paused || !audioContext) return;
        paused = false;
        audioContext.resume();
      },
      cancel
    };
  }

  global.StoryForgeTTS = global.StoryForgeTTS || {};
  global.StoryForgeTTS.createKokoroEngine = createKokoroEngine;
})(window);

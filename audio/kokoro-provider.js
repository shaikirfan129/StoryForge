/* Local Kokoro-82M provider. Weights are downloaded once by the runtime and run in-browser. */
(function (global) {
  'use strict';
  const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
  // Use Kokoro's browser-specific ESM build; esm.sh's Node polyfills can call fs.readFile in browsers.
  const MODULE_URL = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js';
  const VOICES = [
    ['af_heart','Heart','en-US'],['af_bella','Bella','en-US'],['af_nicole','Nicole','en-US'],
    ['af_sarah','Sarah','en-US'],['af_sky','Sky','en-US'],['am_fenrir','Fenrir','en-US'],
    ['am_michael','Michael','en-US'],['bf_emma','Emma','en-GB'],['bf_isabella','Isabella','en-GB'],
    ['bm_george','George','en-GB']
  ].map(([id,name,lang])=>({id,name,lang}));

  function createKokoroEngine(onStatus = () => {}) {
    let modelPromise = null, audioContext = null, activeSource = null, activeReject = null;
    let paused = false, generation = 0;
    function getContext() {
      const AudioContextClass = global.AudioContext || global.webkitAudioContext;
      if (!AudioContextClass) throw new Error('Web Audio is unavailable in this browser.');
      if (!audioContext) audioContext = new AudioContextClass();
      return audioContext;
    }
    async function load() {
      // Create/resume during the Play gesture before the model download awaits.
      const ctx = getContext();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (!modelPromise) {
        modelPromise = (async () => {
          onStatus('Loading Kokoro speech library…');
          const module = await import(MODULE_URL);
          if (!module.KokoroTTS) throw new Error('Kokoro library did not expose KokoroTTS.');
          let device = 'wasm';
          // Only use WebGPU when the browser can actually provide an adapter.
          // Keep Q8 on every device to avoid the much larger FP32 model on phones.
          if (global.navigator?.gpu?.requestAdapter) {
            try { if (await global.navigator.gpu.requestAdapter()) device = 'webgpu'; } catch (_) {}
          }
          onStatus('Loading Kokoro Q8 model. First use needs an internet download…');
          return module.KokoroTTS.from_pretrained(MODEL_ID, {
            dtype: 'q8',
            device,
            progress_callback: event => {
              if (event?.status === 'progress' && Number.isFinite(event.progress)) {
                onStatus('Downloading Kokoro model… ' + Math.round(event.progress) + '%');
              }
            }
          });
        })().catch(error => { modelPromise = null; throw error; });
      }
      return modelPromise;
    }
    function cancel() {
      generation++;
      if (activeSource) { try { activeSource.stop(); } catch (_) {} activeSource = null; }
      if (activeReject) {
        const reject = activeReject; activeReject = null;
        const error = new Error('Playback cancelled'); error.name = 'AbortError'; reject(error);
      }
      paused = false;
    }
    return {
      id:'kokoro-local', label:'Kokoro local neural voice',
      capabilities:{pause:true,resume:true,cancel:true,wordTiming:false,offline:'after-model-download'},
      getVoices(){return VOICES.slice();},
      async load(){await load();},
      isLoaded(){return !!modelPromise;},
      async speak(text, options = {}) {
        const run = generation;
        const model = await load();
        if (run !== generation) { const e = new Error('Playback cancelled'); e.name='AbortError'; throw e; }
        const audio = await model.generate(text,{voice:options.voice?.id||'af_heart',speed:Math.min(2,Math.max(0.5,Number(options.rate)||1))});
        if (run !== generation) { const e = new Error('Playback cancelled'); e.name='AbortError'; throw e; }
        const ctx = getContext();
        if (ctx.state === 'suspended') await ctx.resume();
        const samples = audio.audio, sampleRate = audio.sampling_rate;
        if (!samples || !sampleRate) throw new Error('Kokoro returned an unsupported audio buffer.');
        const buffer = ctx.createBuffer(1,samples.length,sampleRate);
        buffer.copyToChannel(Float32Array.from(samples),0);
        return new Promise((resolve,reject)=>{
          const source=ctx.createBufferSource(); source.buffer=buffer; source.connect(ctx.destination);
          activeSource=source; activeReject=reject;
          source.onended=()=>{if(activeSource!==source)return;activeSource=null;activeReject=null;paused=false;resolve();};
          source.start();
        });
      },
      pause(){if(activeSource&&!paused&&audioContext){paused=true;audioContext.suspend();}},
      resume(){if(paused&&audioContext){paused=false;audioContext.resume();}},
      cancel
    };
  }
  global.StoryForgeTTS=global.StoryForgeTTS||{};
  global.StoryForgeTTS.createKokoroEngine=createKokoroEngine;
})(window);

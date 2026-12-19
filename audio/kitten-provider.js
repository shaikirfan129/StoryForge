/* KittenTTS Web provider — browser-local ONNX Runtime Web. Developer-preview SDK. */
(function (global) {
  'use strict';
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/@kittentts/web/+esm';
  const VOICES = [
    {id:'bella',name:'Bella',lang:'en'},
    {id:'jasper',name:'Jasper',lang:'en'},
    {id:'luna',name:'Luna',lang:'en'},
    {id:'bruno',name:'Bruno',lang:'en'},
    {id:'rosie',name:'Rosie',lang:'en'},
    {id:'hugo',name:'Hugo',lang:'en'},
    {id:'kiki',name:'Kiki',lang:'en'},
    {id:'leo',name:'Leo',lang:'en'}
  ];
  function createKittenEngine(onStatus = () => {}) {
    let ttsPromise = null;
    let audio = null;
    let rejectActive = null;
    let run = 0;
    async function load() {
      if (!ttsPromise) {
        ttsPromise = (async () => {
          onStatus('Loading KittenTTS Web SDK…');
          const sdk = await import(SDK_URL);
          if (!sdk.KittenTTS) throw new Error('KittenTTS Web SDK did not expose KittenTTS.');
          onStatus('Preparing Kitten Nano int8 model (about 25 MB)…');
          return sdk.KittenTTS.create(
            { model:'nano-int8', analytics:false },
            (progress, info) => {
              if (Number.isFinite(progress)) onStatus('Downloading KittenTTS ' + Math.round(progress * 100) + '% · ' + (info?.stage || 'assets'));
            }
          );
        })().catch(error => { ttsPromise = null; throw error; });
      }
      return ttsPromise;
    }
    function cancel() {
      run++;
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); audio = null; }
      if (rejectActive) { const reject = rejectActive; rejectActive = null; const e = new Error('Playback cancelled'); e.name='AbortError'; reject(e); }
    }
    return {
      id:'kitten-local', label:'KittenTTS local neural voice',
      capabilities:{pause:true,resume:true,cancel:true,offline:'after-model-download'},
      getVoices(){return VOICES.slice();},
      async load(){await load();},
      isLoaded(){return !!ttsPromise;},
      async speak(text, options = {}) {
        const thisRun = run;
        const tts = await load();
        if (thisRun !== run) { const e = new Error('Playback cancelled'); e.name='AbortError'; throw e; }
        onStatus('Generating KittenTTS audio…');
        const result = await tts.generate(text, {voice:options.voice?.id || 'luna', speed:Math.min(2,Math.max(0.5,Number(options.rate)||1))});
        if (thisRun !== run) { const e = new Error('Playback cancelled'); e.name='AbortError'; throw e; }
        const src = 'data:audio/wav;base64,' + result.wavBase64();
        return new Promise((resolve,reject) => {
          const player = new Audio(src);
          audio = player;
          rejectActive = reject;
          player.onended = () => { if(audio===player) audio=null; rejectActive=null; resolve(); };
          player.onerror = () => { if(audio===player) audio=null; rejectActive=null; reject(new Error('KittenTTS audio playback failed.')); };
          player.play().catch(error => { if(audio===player) audio=null; rejectActive=null; reject(error); });
        });
      },
      pause(){audio?.pause();},
      resume(){audio?.play().catch(()=>{});},
      cancel
    };
  }
  global.StoryForgeTTS = global.StoryForgeTTS || {};
  global.StoryForgeTTS.createKittenEngine = createKittenEngine;
})(window);

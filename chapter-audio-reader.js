/* StoryForge Chapter Audio Reader — free device/browser SpeechSynthesis module. */
(function(global){
'use strict';
function init({getHtml,saveChapter,plainText}){
 const $=id=>document.getElementById(id);
 const speech={chunks:[],index:0,active:false,paused:false,token:0,voices:[]};
 const MAX_CHUNK=850;

 function audioPlainText(){saveChapter();return plainText(getHtml())}

 // Use the browser's sentence tokenizer when available. It handles abbreviations
 // and punctuation more reliably than splitting on every period.
 function getSentences(text){
  if(typeof Intl!=='undefined'&&Intl.Segmenter){
   const segmenter=new Intl.Segmenter(undefined,{granularity:'sentence'});
   return Array.from(segmenter.segment(text),part=>part.segment.trim()).filter(Boolean);
  }
  return (String(text||'').match(/[^.!?。！？]+(?:[.!?。！？]+["'”’)]*)?/g)||[]).map(s=>s.trim()).filter(Boolean);
 }
 function splitLongSentence(sentence){
  if(sentence.length<=MAX_CHUNK)return [sentence];
  const pieces=sentence.match(/[^,;:—–]+[,;:—–]?|[,;:—–]+/g)||[sentence];
  const out=[];let part='';
  for(const piece of pieces){
   const next=(part+' '+piece).trim();
   if(next.length>MAX_CHUNK&&part){out.push(part);part=piece.trim()}
   else part=next;
  }
  if(part){
   if(part.length<=MAX_CHUNK)out.push(part);
   else {
    const words=part.split(/\s+/);let line='';
    for(const word of words){if((line+' '+word).trim().length>MAX_CHUNK&&line){out.push(line);line=word}else line=(line+' '+word).trim()}
    if(line)out.push(line);
   }
  }
  return out;
 }
 function detectEmotion(sentence){
  const s=sentence.toLowerCase();
  const has=(words)=>words.some(w=>s.includes(w));
  if(/[!?]{2,}/.test(sentence)||has(['screamed','shouted','yelled','furious','rage','enraged','damn it','how dare']))return 'anger';
  if(has(['terrified','terrifying','afraid','fear','horrified','panic','shaking','whispered','please don’t','help me']))return 'fear';
  if(has(['sobbed','wept','tears','heartbroken','grief','mourn','miss you','goodbye forever']))return 'sad';
  if(has(['laughed','giggle','excited','thrilled','amazing','wonderful','fantastic','incredible','cheered']))return 'joy';
  if(has(['love you','darling','sweetheart','gently','softly','tenderly','held her hand','kissed']))return 'tender';
  if(has(['perhaps','maybe','wondered','curious','why would','what if','strange']))return 'curious';
  if(has(['suddenly','silence','footsteps','shadow','darkness','behind him','heartbeat','door creaked','somewhere in the']))return 'suspense';
  if(/[?؟]$/.test(sentence))return 'curious';
  return 'neutral';
 }
 function audioChunks(text){
  const sentences=getSentences(String(text||'').replace(/\r\n/g,'\n'));
  const chunks=[];let current='',emotion='neutral';
  for(const sentence of sentences){
   const detected=detectEmotion(sentence);
   const parts=splitLongSentence(sentence);
   for(const part of parts){
    const next=(current+' '+part).trim();
    if(current&&(next.length>MAX_CHUNK||detected!==emotion)){
     chunks.push({text:current,emotion});current=part;emotion=detected;
    }else{current=next;if(!chunks.length&&current===part)emotion=detected;}
   }
  }
  if(current)chunks.push({text:current,emotion});
  return chunks;
 }
 function expressiveSettings(emotion,baseRate){
  const settings={
   neutral:{rate:1,pitch:1,volume:1,label:'Narration'},
   joy:{rate:1.08,pitch:1.12,volume:1,label:'Joy'},
   sad:{rate:.88,pitch:.88,volume:.9,label:'Sadness'},
   anger:{rate:1.12,pitch:1.08,volume:1,label:'Anger'},
   fear:{rate:1.06,pitch:1.16,volume:.92,label:'Fear'},
   tender:{rate:.9,pitch:1.04,volume:.88,label:'Tender'},
   curious:{rate:1.02,pitch:1.08,volume:1,label:'Curiosity'},
   suspense:{rate:.86,pitch:.94,volume:.92,label:'Suspense'}
  };
  const v=settings[emotion]||settings.neutral;
  return {...v,rate:Math.max(.65,Math.min(2,baseRate*v.rate))};
 }
 function refreshAudioVoices(){
  if(!('speechSynthesis'in window))return;
  speech.voices=window.speechSynthesis.getVoices();
  const select=$('audioVoice'),previous=select.value;
  select.innerHTML='';
  const voices=speech.voices;
  const english=voices.filter(v=>/^en(-|$)/i.test(v.lang));
  const available=english.length?english:voices;
  // Prefer commonly higher-quality system voices in the ordering, but never
  // force a voice: the reader remains compatible with any installed voice.
  const quality=/google|natural|neural|enhanced|premium/i;
  available.sort((a,b)=>Number(quality.test(b.name))-Number(quality.test(a.name)));
  available.forEach(v=>{
   const option=document.createElement('option');
   option.value=String(voices.indexOf(v));
   option.textContent=v.name+' ('+v.lang+')'+(quality.test(v.name)?' · enhanced':'')+(v.default?' · default':'');
   select.appendChild(option);
  });
  if(previous&&[...select.options].some(o=>o.value===previous))select.value=previous;
 }
 function audioVoice(){
  const i=Number($('audioVoice').value);
  return Number.isInteger(i)?speech.voices[i]||null:null;
 }
 function audioUi(){
  $('audioPlay').disabled=speech.active&&!speech.paused;
  $('audioPause').disabled=!speech.active||speech.paused;
  $('audioStop').disabled=!speech.active;
 }
 function stopChapterAudio(message='Playback stopped.'){
  speech.token++;window.speechSynthesis?.cancel();speech.active=false;speech.paused=false;speech.chunks=[];speech.index=0;audioUi();$('audioStatus').textContent=message;
 }
 function speakAudioChunk(token){
  if(token!==speech.token||!speech.active)return;
  if(speech.index>=speech.chunks.length){stopChapterAudio('Finished reading this chapter.');return}
  const section=speech.chunks[speech.index];\n  const utterance=new SpeechSynthesisUtterance(section.text);
  const voice=audioVoice();if(voice)utterance.voice=voice;
  const expressive=$('audioExpression')?.value!=='off';\n  const style=expressive?expressiveSettings(section.emotion,Number($('audioRate').value)||1):expressiveSettings('neutral',Number($('audioRate').value)||1);\n  utterance.rate=style.rate;\n  utterance.pitch=style.pitch;\n  utterance.volume=style.volume;
  utterance.onend=()=>{
   if(token!==speech.token||!speech.active)return;
   speech.index++;
   $('audioStatus').textContent='Reading · '+speech.index+' of '+speech.chunks.length+' sections';
   speakAudioChunk(token);
  };
  utterance.onerror=e=>{
   if(token!==speech.token||e.error==='canceled'||e.error==='interrupted')return;
   stopChapterAudio('Audio playback error: '+e.error+'. Try another device voice.');
  };
  $('audioStatus').textContent='Reading · '+(speech.index+1)+' of '+speech.chunks.length+' · '+(expressive?style.label:'Standard narration');
  window.speechSynthesis.speak(utterance);
 }
 $('audioPlay').onclick=()=>{
  if(!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){
   $('audioStatus').textContent='This browser does not provide built-in speech. Try Chrome or install a device text-to-speech voice.';return;
  }
  if(speech.active&&speech.paused){window.speechSynthesis.resume();speech.paused=false;audioUi();$('audioStatus').textContent='Resumed reading.';return}
  const text=audioPlainText();
  if(!text){$('audioStatus').textContent='This chapter is empty. Add some text first.';return}
  stopChapterAudio('Preparing chapter audio…');
  speech.chunks=audioChunks(text);speech.index=0;speech.active=true;speech.paused=false;
  const token=speech.token;audioUi();speakAudioChunk(token);
 };
 $('audioPause').onclick=()=>{if(!speech.active)return;window.speechSynthesis.pause();speech.paused=true;audioUi();$('audioStatus').textContent='Paused. Tap Play to resume.'};
 $('audioStop').onclick=()=>stopChapterAudio();
 $('audioRate').onchange=()=>{
  if(speech.active&&!speech.paused){window.speechSynthesis.cancel();speakAudioChunk(speech.token)}
 };
 $('audioExpression')?.addEventListener('change',()=>{if(speech.active&&!speech.paused){window.speechSynthesis.cancel();speakAudioChunk(speech.token)}});\n $('audioVoice').onchange=()=>{
  if(speech.active&&!speech.paused){window.speechSynthesis.cancel();speakAudioChunk(speech.token)}
 };
 if('speechSynthesis'in window){
  refreshAudioVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged',refreshAudioVoices);
  window.speechSynthesis.onvoiceschanged=refreshAudioVoices;
 }
 return {stop:stopChapterAudio};
}
global.StoryForgeChapterAudio={init};
})(window);

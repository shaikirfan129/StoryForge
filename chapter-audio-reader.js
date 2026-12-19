/* StoryForge Chapter Audio Reader — free device/browser SpeechSynthesis module. */
(function(global){
'use strict';
function init({getHtml,saveChapter,plainText}){
 const $=id=>document.getElementById(id);
 /* Free chapter audio reader: uses the browser/device SpeechSynthesis engine. */
const chapterSpeech={chunks:[],index:0,active:false,paused:false,token:0,voices:[]};
function audioPlainText(){saveChapter();return plainText(getHtml())}
function audioChunks(text,max=190){
 const sentences=String(text||'').match(/[^.!?。！？]+[.!?。！？]?/g)||[];
 const chunks=[];let part='';
 for(const sentence of sentences){const s=sentence.trim();if(!s)continue;
  if(s.length>max){if(part){chunks.push(part);part=''}for(let i=0;i<s.length;i+=max)chunks.push(s.slice(i,i+max));continue}
  if((part+' '+s).trim().length>max){if(part)chunks.push(part);part=s}else part=(part+' '+s).trim();
 }
 if(part)chunks.push(part);return chunks;
}
function refreshAudioVoices(){
 if(!('speechSynthesis'in window))return;
 chapterSpeech.voices=window.speechSynthesis.getVoices();
 const select=document.getElementById('audioVoice'),previous=select.value;
 select.innerHTML='';
 const voices=chapterSpeech.voices;
 const preferred=voices.filter(v=>/^en(-|$)/i.test(v.lang));
 (preferred.length?preferred:voices).forEach(v=>{const option=document.createElement('option');option.value=String(voices.indexOf(v));option.textContent=v.name+' ('+v.lang+')'+(v.default?' · default':'' );select.appendChild(option)});
 if(previous&&[...select.options].some(o=>o.value===previous))select.value=previous;
}
function audioVoice(){const i=Number(document.getElementById('audioVoice').value);return Number.isInteger(i)?chapterSpeech.voices[i]||null:null}
function audioUi(){
 document.getElementById('audioPlay').disabled=chapterSpeech.active&&!chapterSpeech.paused;
 document.getElementById('audioPause').disabled=!chapterSpeech.active||chapterSpeech.paused;
 document.getElementById('audioStop').disabled=!chapterSpeech.active;
}
function stopChapterAudio(message='Playback stopped.'){
 chapterSpeech.token++;window.speechSynthesis?.cancel();chapterSpeech.active=false;chapterSpeech.paused=false;chapterSpeech.chunks=[];chapterSpeech.index=0;audioUi();document.getElementById('audioStatus').textContent=message;
}
function speakAudioChunk(token){
 if(token!==chapterSpeech.token||!chapterSpeech.active)return;
 if(chapterSpeech.index>=chapterSpeech.chunks.length){stopChapterAudio('Finished reading this chapter.');return}
 const utterance=new SpeechSynthesisUtterance(chapterSpeech.chunks[chapterSpeech.index]);
 const voice=audioVoice();if(voice)utterance.voice=voice;
 utterance.rate=Number(document.getElementById('audioRate').value)||1;
 utterance.onend=()=>{if(token!==chapterSpeech.token||!chapterSpeech.active)return;chapterSpeech.index++;document.getElementById('audioStatus').textContent='Reading · '+chapterSpeech.index+' of '+chapterSpeech.chunks.length+' parts';speakAudioChunk(token)};
 utterance.onerror=e=>{if(token!==chapterSpeech.token)return;if(e.error==='canceled'||e.error==='interrupted')return;stopChapterAudio('Audio playback error: '+e.error+'. Try another device voice.')};
 document.getElementById('audioStatus').textContent='Reading · '+(chapterSpeech.index+1)+' of '+chapterSpeech.chunks.length+' parts';
 window.speechSynthesis.speak(utterance);
}
document.getElementById('audioPlay').onclick=()=>{
 if(!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){ document.getElementById('audioStatus').textContent='This browser does not provide built-in speech. Try Chrome or install a device text-to-speech voice.';return}
 if(chapterSpeech.active&&chapterSpeech.paused){window.speechSynthesis.resume();chapterSpeech.paused=false;audioUi();document.getElementById('audioStatus').textContent='Resumed reading.';return}
 const text=audioPlainText();if(!text){document.getElementById('audioStatus').textContent='This chapter is empty. Add some text first.';return}
 stopChapterAudio('Preparing chapter audio…');chapterSpeech.chunks=audioChunks(text);chapterSpeech.index=0;chapterSpeech.active=true;chapterSpeech.paused=false;const token=chapterSpeech.token;audioUi();speakAudioChunk(token);
};
document.getElementById('audioPause').onclick=()=>{if(!chapterSpeech.active)return;window.speechSynthesis.pause();chapterSpeech.paused=true;audioUi();document.getElementById('audioStatus').textContent='Paused. Tap Play to resume.'};
document.getElementById('audioStop').onclick=()=>stopChapterAudio();
document.getElementById('audioRate').onchange=()=>{if(chapterSpeech.active&&!chapterSpeech.paused){const position=chapterSpeech.index;window.speechSynthesis.cancel();chapterSpeech.index=position;speakAudioChunk(chapterSpeech.token)}};
document.getElementById('audioVoice').onchange=()=>{if(chapterSpeech.active&&!chapterSpeech.paused){const position=chapterSpeech.index;window.speechSynthesis.cancel();chapterSpeech.index=position;speakAudioChunk(chapterSpeech.token)}};
if('speechSynthesis'in window){refreshAudioVoices();window.speechSynthesis.onvoiceschanged=refreshAudioVoices}


 return {stop:stopChapterAudio};
}
global.StoryForgeChapterAudio={init};
})(window);

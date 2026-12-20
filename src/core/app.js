import {LIBRARY_KEY,loadLibrary,saveLibrary} from '../modules/library/store.js';
import {STORY_BIBLE_SHEETS,normalizeLibrary,addBookDefaults} from '../modules/library/book-model.js';
import {addBookNote,addPlannerItem} from '../modules/library/notes-planner.js';
import {loadGoals,saveGoals,getTodayChallenge,recordWriting,goalProgress} from '../modules/goals/goal-planner.js';
import {createBookContextManager} from '../modules/ai/context-manager.js';
import {plainText,safeHtml,coverMarkup,validBackupBook,setEditorContent,plainToHtml} from '../modules/editor/content.js';
import {extractDocument} from '../modules/import-export/document-importer.js';
import {downloadBackup,validateBackupPayload,remapConflictingIds} from '../modules/import-export/backup-manager.js';
import {registerAppServiceWorker,setupInstallPrompt} from '../modules/pwa/lifecycle.js';
import {initDirectChat} from '../modules/ai/direct-chat.js';
import {initVihaanAssistant} from '../modules/ai/vihaan-assistant.js';
import {initImportExport} from '../modules/import-export/controller.js';
import {initApiKeySettings} from '../modules/account/api-key-settings.js';
import {initLibraryViews} from '../modules/library/views.js';
(()=>{'use strict';
const sheets=STORY_BIBLE_SHEETS;
let data=normalizeLibrary(loadLibrary()),goals=loadGoals(),kind='standalone',bookId=null,chapterId=null,sheet=sheets[0],lastSavedWords=0;
const contextManager=createBookContextManager();
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function save(){saveLibrary(data,message=>{$('saveStatus').textContent=message})}
function current(){return data.books.find(b=>b.id===bookId)}
function activeChapter(){return current()?.chapters.find(c=>c.id===chapterId)}
function toast(msg){$('toast').textContent=msg;$('toast').style.display='block';setTimeout(()=>$('toast').style.display='none',1800)}
let activeSection='home';
function setSection(name){
 if(name==='library'&&$('bookView').classList.contains('hidden')===false){saveChapter();contextManager.leave();$('bookView').classList.add('hidden');}
 if(name!=='library'&&!$('bookView').classList.contains('hidden')){saveChapter();contextManager.leave();$('bookView').classList.add('hidden');$('vihaanFab').classList.remove('visible');$('vihaanPanel').classList.remove('open');}
 if(name!=='library'&&$('bibleView').classList.contains('hidden')===false){saveSheet();$('bibleView').classList.add('hidden');$('workspace').classList.remove('hidden');}
 activeSection=name;
 ['home','library','ai','account'].forEach(key=>$(key+'View').classList.toggle('hidden',key!==name));
 document.querySelectorAll('[data-nav]').forEach(btn=>{const on=btn.dataset.nav===name;btn.classList.toggle('active',on);if(on)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current')});
 if(name==='home')drawHome();
 if(name==='library')drawLibrary();
}
const {drawHome,drawLibrary}=initLibraryViews({data,$,esc,coverMarkup,setSection,openBook,getKind:()=>kind});
function openBook(id){chapterAudio.stop('Story opened. Ready to read a chapter.');bookId=id;const b=current();if(!b)return;contextManager.enter(b);$('vihaanFab').classList.add('visible');$('vihaanPanel').classList.remove('open');$('libraryView').classList.add('hidden');$('bookView').classList.remove('hidden');$('bookTitle').textContent=b.title;$('bookSynopsis').textContent=b.synopsis||'No description yet.';$('bookKind').textContent=b.kind==='series'?'SERIES':'STANDALONE';$('bookCover').innerHTML=b.cover?coverMarkup(b.cover):esc(b.title); $('workspace').classList.remove('hidden');$('bibleView').classList.add('hidden');if(!Array.isArray(b.chapters))b.chapters=[];if(!b.chapters.length)b.chapters.push({id:uid(),title:'Chapter 1',text:''});chapterId=b.chapters[0].id;drawChapters();refreshVihaanContext()}
function uid(){return 'id_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7)}
function drawChapters(){chapterAudio.stop('Chapter changed. Ready to read the selected chapter.');const b=current(),c=activeChapter();contextManager.update(b?.editions?.[0]||null,c);$('chapterList').innerHTML=b.chapters.map(x=>'<button data-chapter="'+x.id+'" class="'+(x.id===chapterId?'active':'')+'">'+esc(x.title)+'</button>').join('');document.querySelectorAll('[data-chapter]').forEach(el=>el.onclick=()=>{saveChapter();chapterId=el.dataset.chapter;drawChapters()});$('chapterTitle').textContent=c?.title||'Chapter';setEditorContent($('chapterEditor'),c?.text||'',esc);$('readingPane').innerHTML=safeHtml(c?.text||'');lastSavedWords=plainText(c?.text||'').match(/\\S+/g)?.length||0;countWords()}
function countWords(){const t=$('chapterEditor').innerText.trim();$('wordCount').textContent=(t?t.split(/\s+/).length:0)+' words'}
function saveChapter(){const c=activeChapter();if(c){const next=$('chapterEditor').innerHTML;const words=plainText(next).match(/\\S+/g)?.length||0;const delta=words-lastSavedWords;if(delta>0){recordWriting(goals,delta);drawGoalWidgets()}lastSavedWords=words;c.text=next;save()}}
$('chapterEditor').addEventListener('input',()=>{saveChapter();$('readingPane').innerHTML=safeHtml($('chapterEditor').innerHTML);countWords()});

const chapterAudio=StoryForgeChapterAudio.init({getHtml:()=> $('chapterEditor').innerHTML,saveChapter,plainText});
$('backBtn').onclick=()=>{saveChapter();contextManager.leave();$('vihaanFab').classList.remove('visible');$('vihaanPanel').classList.remove('open');$('bookView').classList.add('hidden');$('libraryView').classList.remove('hidden');drawLibrary()};
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;drawLibrary()});
$('clearLibraryBtn').onclick=()=>{if(!data.books.length){toast('Library is already empty');return}$('clearDataCount').textContent=data.books.length+' book(s) and all their chapters';$('clearDataStep1').classList.remove('hidden');$('clearDataStep2').classList.add('hidden');$('clearDataDialog').showModal()};
$('clearDataCancel').onclick=()=>$('clearDataDialog').close();$('clearDataCancelFinal').onclick=()=>$('clearDataDialog').close();
$('clearDataContinue').onclick=()=>{$('clearDataStep1').classList.add('hidden');$('clearDataStep2').classList.remove('hidden')};
$('clearDataFinal').onclick=()=>{chapterAudio.stop('Library cleared.');data.books=[];bookId=null;chapterId=null;save();$('bookView').classList.add('hidden');$('libraryView').classList.remove('hidden');$('vihaanFab').classList.remove('visible');$('vihaanPanel').classList.remove('open');drawLibrary();drawHome();$('clearDataDialog').close();toast('Library data cleared')};
$('newBookBtn').onclick=()=>bookForm();
function bookForm(b){const title=prompt('Story title:',b?.title||'');if(title===null||!title.trim())return;const synopsis=prompt('Short description (optional):',b?.synopsis||'')??'';const author=prompt('Author name (optional):',b?.author||'')??'';if(b){b.title=title.trim();b.synopsis=synopsis;b.author=author;save();openBook(b.id)}else{const item=addBookDefaults({id:uid(),title:title.trim(),synopsis,author,kind,chapters:[{id:uid(),title:'Chapter 1',text:''}]});data.books.push(item);save();openBook(item.id)}}
$('editBookBtn').onclick=()=>bookForm(current());
$('vihaanFab').onclick=()=>{saveChapter();refreshVihaanContext();$('vihaanPanel').classList.toggle('open')};$('vihaanClose').onclick=()=>$('vihaanPanel').classList.remove('open');
$('deleteBookBtn').onclick=()=>{if(confirm('Delete this story and its local notes?')){data.books=data.books.filter(b=>b.id!==bookId);save();$('bookView').classList.add('hidden');$('libraryView').classList.remove('hidden');drawLibrary()}};
$('addChapterBtn').onclick=()=>{saveChapter();const b=current(),c={id:uid(),title:'Chapter '+(b.chapters.length+1),text:''};b.chapters.push(c);chapterId=c.id;save();drawChapters()};
$('deleteChapterBtn').onclick=()=>{const b=current(),c=activeChapter();if(!b||!c)return;if(!confirm('Permanently delete “'+c.title+'”? This chapter text cannot be recovered from the app.'))return;saveChapter();const index=b.chapters.findIndex(x=>x.id===chapterId);b.chapters=b.chapters.filter(x=>x.id!==chapterId);chapterId=b.chapters.length?b.chapters[Math.min(index,b.chapters.length-1)].id:null;save();drawChapters();toast('Chapter deleted')};
$('importChapterBtn').onclick=()=>{const b=current();if(!b){alert('Open a story first.');return}$('chapterFileInput').click()};
$('chapterFileInput').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;const btn=$('importChapterBtn');try{btn.disabled=true;btn.textContent='Loading…';const extracted=await extractDocument(file,esc);const isHtml=/<(p|div|h[1-6]|br|ul|ol|blockquote)\b/i.test(extracted);const doc=new DOMParser().parseFromString(String(extracted),'text/html');const plain=isHtml?(doc.body?.innerText||doc.body?.textContent||''):String(extracted);if(!plain.trim())throw Error('No readable text was found in this document. Scanned PDFs need OCR first.');const suggested=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();const title=prompt('Chapter title:',suggested||'Imported chapter');if(title===null||!title.trim())return;const html=isHtml?safeHtml(extracted):plainToHtml(extracted);saveChapter();const b=current();const chapter={id:uid(),title:title.trim(),text:html,sourceName:file.name};b.chapters.push(chapter);chapterId=chapter.id;save();drawChapters();$('writeMode').click();toast('Document imported as a new chapter')}catch(err){alert('Chapter import failed: '+(err?.message||String(err)))}finally{btn.disabled=false;btn.textContent='Import document';e.target.value=''}};
$('writeMode').onclick=()=>{$('chapterEditor').classList.remove('hidden');$('editorToolbar').classList.remove('hidden');$('readingPane').classList.add('hidden');$('writeMode').classList.add('active');$('readMode').classList.remove('active')};
$('readMode').onclick=()=>{saveChapter();$('readingPane').innerHTML=safeHtml($('chapterEditor').innerHTML);$('chapterEditor').classList.add('hidden');$('readingPane').classList.remove('hidden');$('editorToolbar').classList.add('hidden');$('readMode').classList.add('active');$('writeMode').classList.remove('active')};
$('bibleBtn').onclick=()=>{saveChapter();$('workspace').classList.add('hidden');$('bibleView').classList.remove('hidden');drawSheets()};
function drawSheets(){const b=current();$('sheetTabs').innerHTML=sheets.map(n=>'<button data-sheet="'+esc(n)+'" class="'+(n===sheet?'active':'')+'">'+esc(n)+'</button>').join('');document.querySelectorAll('[data-sheet]').forEach(el=>el.onclick=()=>{saveSheet();sheet=el.dataset.sheet;drawSheets()});$('sheetLabel').textContent=sheet;$('sheetText').value=b.bible?.[sheet]||''}
function saveSheet(){const b=current();b.bible=b.bible||{};b.bible[sheet]=$('sheetText').value;save()}

const {refreshVihaanContext}=initVihaanAssistant({data,current,activeChapter,saveChapter,$,sheets,plainText,safeHtml,toast,countWords});

initDirectChat({data,$,esc,setSection,refreshAiBookOptions});

$('uploadCoverBtn').onclick=()=>$('coverInput').click();
$('removeCoverBtn').onclick=()=>{const b=current();if(!b)return;b.cover='';save();openBook(b.id);drawLibrary();toast('Cover removed')};
$('coverInput').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;if(!file.type.startsWith('image/')){alert('Choose an image file.');return}try{const img=new Image(),url=URL.createObjectURL(file);await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url});const c=document.createElement('canvas'),scale=Math.min(1,900/Math.max(img.width,img.height));c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);current().cover=c.toDataURL('image/jpeg',.82);save();openBook(bookId);drawLibrary();toast('Cover updated')}catch(err){alert('Could not load that image.')}finally{e.target.value=''}};
$('editorToolbar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;$('chapterEditor').focus();if(b.dataset.cmd)document.execCommand(b.dataset.cmd,false,null);if(b.dataset.block)document.execCommand('formatBlock',false,b.dataset.block);saveChapter();countWords()});

$('sheetText').addEventListener('input',saveSheet);$('saveSheet').onclick=()=>{saveSheet();toast('Story Bible saved')};
$('closeBible').onclick=()=>{$('bibleView').classList.add('hidden');$('workspace').classList.remove('hidden')};
initImportExport({data,$,esc,sheets,extractDocument,downloadBackup,validateBackupPayload,remapConflictingIds,validBackupBook,plainToHtml,safeHtml,save,drawLibrary,drawHome,openBook,uid,toast,setKind:value=>{kind=value}});
window.addEventListener('beforeunload',save);
const installApp=setupInstallPrompt({onAvailable:()=>$('installBtn').classList.remove('hidden')});
$('installBtn').onclick=async()=>{if(await installApp())$('installBtn').classList.add('hidden')};
window.addEventListener('load',registerAppServiceWorker);
initApiKeySettings({$,toast});
drawLibrary();
setSection('home');
})();

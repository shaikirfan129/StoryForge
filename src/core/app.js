import {loadLibrary,saveLibrary} from '../modules/library/store.js';
import {STORY_BIBLE_SHEETS,normalizeLibrary,addBookDefaults,normalizeGenres} from '../modules/library/book-model.js';
import {addBookNote,addPlannerItem} from '../modules/library/notes-planner.js';
import {loadGoals,saveGoals,getTodayChallenge,recordWriting} from '../modules/goals/goal-planner.js';
import {createBookContextManager} from '../modules/ai/context-manager.js';
import {plainText,safeHtml,coverMarkup,validBackupBook,setEditorContent,plainToHtml} from '../modules/editor/content.js';
import {countWords as countWordsInText} from '../modules/editor/word-count.js';
import {extractDocument} from '../modules/import-export/document-importer.js';
import {downloadBackup,validateBackupPayload,remapConflictingIds} from '../modules/import-export/backup-manager.js';
import {registerAppServiceWorker,setupInstallPrompt} from '../modules/pwa/lifecycle.js';
import {createNavigationController} from './navigation.js';
import {initDirectChat} from '../modules/ai/direct-chat.js';
import {initVihaanAssistant} from '../modules/ai/vihaan-assistant.js';
import {initImportExport} from '../modules/import-export/controller.js';
import {initApiKeySettings} from '../modules/account/api-key-settings.js';
import {initLibraryViews} from '../modules/library/views.js';
import {getBookOverviewStats} from '../modules/library/book-overview.js';
import {getActiveEdition,getDefaultEdition,createEdition,renameEdition,switchEdition,setDefaultEdition,archiveEdition,restoreEdition,deleteEdition} from '../modules/library/edition-manager.js';
(async()=>{'use strict';
const sheets=STORY_BIBLE_SHEETS;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.addEventListener('load',registerAppServiceWorker,{once:true});
const installApp=setupInstallPrompt({onAvailable:()=>$('installBtn').classList.remove('hidden')});
$('installBtn').onclick=async()=>{if(await installApp())$('installBtn').classList.add('hidden')};
let data=normalizeLibrary(await loadLibrary(message=>{$('saveStatus').textContent=message})),goals=loadGoals(),kind='standalone',bookId=null,chapterId=null,sheet=sheets[0],lastSavedWords=0;
if(data.books.length){
 await saveLibrary(data,message=>{$('saveStatus').textContent=message});
}
const contextManager=createBookContextManager();
function save(){return saveLibrary(data,message=>{$('saveStatus').textContent=message})}
function drawGoalWidgets(){const today=getTodayChallenge(goals);const pct=Math.min(100,Math.round(today.words/Math.max(1,today.target)*100));if($('homeGoalCount'))$('homeGoalCount').textContent=today.words.toLocaleString()+' / '+today.target.toLocaleString()+' words';if($('homeGoalPercent'))$('homeGoalPercent').textContent=pct+'%';if($('homeGoalBar'))$('homeGoalBar').style.width=pct+'%';if($('homeGoalStatus'))$('homeGoalStatus').textContent=today.status==='completed'?'Daily challenge completed!':Math.max(0,today.target-today.words).toLocaleString()+' words remaining today.';if($('dailyMode'))$('dailyMode').value=goals.dailySettings.mode;if($('dailyTarget'))$('dailyTarget').value=today.target;}
function current(){return data.books.find(b=>b.id===bookId)}
function activeEdition(){return getActiveEdition(current())}
function activeChapter(){return current()?.chapters.find(c=>c.id===chapterId)}
function toast(msg){$('toast').textContent=msg;$('toast').style.display='block';setTimeout(()=>$('toast').style.display='none',1800)}
let navigation;
function setSection(name){return navigation ? navigation.navigate(name) : false;}
const {drawHome,drawLibrary}=initLibraryViews({data,$,esc,coverMarkup,setSection,openBook,getKind:()=>kind,setKind:value=>{kind=value}});
navigation=createNavigationController({
 documentRef:document,
 onBeforeNavigate:({to})=>{
  if(!$('bookView').classList.contains('hidden')){
   saveChapter();contextManager.leave();$('vihaanFab').classList.remove('visible');$('vihaanPanel').classList.remove('open');$('bookView').classList.add('hidden');
  }
  if(!$('bibleView').classList.contains('hidden')){
   saveSheet();$('bibleView').classList.add('hidden');$('workspace').classList.remove('hidden');
  }
  if(!$('notesView').classList.contains('hidden')){
   $('notesView').classList.add('hidden');$('workspace').classList.remove('hidden');
  }
  if(!$('plannerView').classList.contains('hidden')){
   $('plannerView').classList.add('hidden');$('workspace').classList.remove('hidden');
  }
 },
 onAfterNavigate:({to})=>{
  if(to==='home'){drawHome();drawGoalWidgets();}
  if(to==='library')drawLibrary();
 }
});
function drawBookOverview(book){
 const stats=getBookOverviewStats(book,plainText);
 $('bookAuthor').textContent=book.author||'Author not set';
 $('bookGenres').textContent=(Array.isArray(book.genres)?book.genres:[]).join(' · ')||'Genre not set';
 $('overviewEditionCount').textContent=stats.editionCount;
 $('overviewChapterCount').textContent=stats.chapterCount;
 $('overviewWordCount').textContent=stats.wordCount.toLocaleString();
 $('overviewBibleCount').textContent=stats.bibleSheetsCompleted+' / '+stats.bibleSheetCount;
 $('overviewNotesCount').textContent=stats.noteCount;
 $('overviewPlannerCount').textContent=stats.completedPlannerTaskCount+' / '+stats.plannerTaskCount;
}
function openBook(id){chapterAudio.stop('Story opened. Ready to read a chapter.');bookId=id;const b=current();if(!b)return;const defaultEdition=getDefaultEdition(b);if(defaultEdition)switchEdition(b,defaultEdition.id);contextManager.enter(b,activeEdition());if($('bookStatus'))$('bookStatus').value=b.status||'priority-1';$('vihaanFab').classList.add('visible');$('vihaanPanel').classList.remove('open');$('libraryView').classList.add('hidden');$('bookView').classList.remove('hidden');$('bookTitle').textContent=b.title;$('bookSynopsis').textContent=b.synopsis||'No description yet.';$('bookKind').textContent=b.kind==='series'?'SERIES':'STANDALONE';$('bookCover').innerHTML=b.cover?coverMarkup(b.cover):esc(b.title);if(!Array.isArray(b.chapters))b.chapters=[];if(!b.chapters.length)b.chapters.push({id:uid(),title:'Chapter 1',text:''});drawBookOverview(b);drawEditionControls(b); $('workspace').classList.remove('hidden');$('bibleView').classList.add('hidden');$('notesView').classList.add('hidden');$('plannerView').classList.add('hidden');chapterId=b.chapters[0].id;drawChapters();refreshVihaanContext()}
function uid(){return 'id_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7)}
function drawChapters(){chapterAudio.stop('Chapter changed. Ready to read the selected chapter.');const b=current(),c=activeChapter();contextManager.update(activeEdition(),c);$('chapterList').innerHTML=b.chapters.map(x=>'<button data-chapter="'+x.id+'" class="'+(x.id===chapterId?'active':'')+'">'+esc(x.title)+'</button>').join('');document.querySelectorAll('[data-chapter]').forEach(el=>el.onclick=()=>{saveChapter();chapterId=el.dataset.chapter;drawChapters()});$('chapterTitle').textContent=c?.title||'Chapter';setEditorContent($('chapterEditor'),c?.text||'',esc);$('readingPane').innerHTML=safeHtml(c?.text||'');lastSavedWords=countWordsInText(plainText(c?.text||''));countWords()}
function countWords(){const t=$('chapterEditor').innerText.trim();$('wordCount').textContent=(t?t.split(/\s+/).length:0)+' words'}
function saveChapter(){const c=activeChapter();if(c){const next=$('chapterEditor').innerHTML;const words=countWordsInText(plainText(next));const delta=words-lastSavedWords;if(delta>0){recordWriting(goals,delta);drawGoalWidgets()}lastSavedWords=words;c.text=next;save()}}
$('chapterEditor').addEventListener('input',()=>{saveChapter();$('readingPane').innerHTML=safeHtml($('chapterEditor').innerHTML);countWords()});

const chapterAudio=StoryForgeChapterAudio.init({getHtml:()=> $('chapterEditor').innerHTML,saveChapter,plainText});
$('backBtn').onclick=()=>{saveChapter();contextManager.leave();$('vihaanFab').classList.remove('visible');$('vihaanPanel').classList.remove('open');$('bookView').classList.add('hidden');$('libraryView').classList.remove('hidden');drawLibrary()};
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;drawLibrary()});
$('clearLibraryBtn').onclick=()=>{if(!data.books.length){toast('Library is already empty');return}$('clearDataCount').textContent=data.books.length+' book(s) and all their chapters';$('clearDataStep1').classList.remove('hidden');$('clearDataStep2').classList.add('hidden');$('clearDataDialog').showModal()};
$('clearDataCancel').onclick=()=>$('clearDataDialog').close();$('clearDataCancelFinal').onclick=()=>$('clearDataDialog').close();
$('clearDataContinue').onclick=()=>{$('clearDataStep1').classList.add('hidden');$('clearDataStep2').classList.remove('hidden')};
$('clearDataFinal').onclick=async()=>{
 const confirmButton=$('clearDataFinal');
 const previousBooks=data.books;
 confirmButton.disabled=true;

 try{
  data.books=[];
  const saved=await saveLibrary(data,message=>{$('saveStatus').textContent=message});

  if(!saved){
   data.books=previousBooks;
   drawLibrary();
   drawHome();
   toast('Could not save the change. Your existing stories are still intact.');
   return;
  }

  bookId=null;
  chapterId=null;
  contextManager.leave();

  try{
   chapterAudio.stop('All stories cleared.');
  }catch(error){
   console.warn('Audio stop skipped',error);
  }

  $('bookView').classList.add('hidden');
  $('libraryView').classList.remove('hidden');
  $('vihaanFab').classList.remove('visible');
  $('vihaanPanel').classList.remove('open');
  $('bibleView').classList.add('hidden');
  $('notesView').classList.add('hidden');
  $('plannerView').classList.add('hidden');
  $('workspace').classList.remove('hidden');

  drawLibrary();
  drawHome();
  $('clearDataDialog').close();
  toast('All stories removed from Library and Home.');
 }catch(error){
  data.books=previousBooks;
  console.error('StoryForge clear-data failed',error);
  toast('Could not clear library data. Your existing stories are still intact.');
 }finally{
  confirmButton.disabled=false;
 }
};
let editingBookId=null;
document.addEventListener('click',event=>{const trigger=event.target.closest('#newBookBtn');if(!trigger)return;event.preventDefault();event.stopPropagation();bookForm()});
function bookForm(b){
 editingBookId=b?.id||null;
 $('storyFormTitle').textContent=b?'Edit story':'Create a story';
 $('storyTitleInput').value=b?.title||'';
 $('storySynopsisInput').value=b?.synopsis||'';
 $('storyAuthorInput').value=b?.author||'';
 $('storyGenresInput').value=Array.isArray(b?.genres)?b.genres.join(', '):'';
 $('storyFormDialog').classList.remove('hidden');
 $('storyFormDialog').setAttribute('aria-hidden','false');
 document.body.style.overflow='hidden';
 requestAnimationFrame(()=>$('storyTitleInput').focus());
}
$('storyForm').addEventListener('submit',event=>{
 event.preventDefault();
 const title=$('storyTitleInput').value.trim();
 if(!title){$('storyTitleInput').focus();return}
 const synopsis=$('storySynopsisInput').value.trim();
 const author=$('storyAuthorInput').value.trim();
 const genres=normalizeGenres($('storyGenresInput').value.split(','));
 if(editingBookId){
  const book=data.books.find(item=>item.id===editingBookId);
  if(!book){toast('This story could not be found.');return}
  book.title=title;book.synopsis=synopsis;book.author=author;book.genres=genres;save();
  closeStoryForm();drawLibrary();openBook(book.id);
 }else{
  const item=addBookDefaults({id:uid(),title,synopsis,author,genres,kind,chapters:[{id:uid(),title:'Chapter 1',text:''}]});
  data.books.push(item);save();
  closeStoryForm();drawLibrary();drawHome();openBook(item.id);
 }
});
function closeStoryForm(){$('storyFormDialog').classList.add('hidden');$('storyFormDialog').setAttribute('aria-hidden','true');document.body.style.overflow='';editingBookId=null}
$('cancelStoryForm').onclick=closeStoryForm;
$('storyFormDialog').addEventListener('click',event=>{if(event.target===$('storyFormDialog'))closeStoryForm()});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('storyFormDialog').classList.contains('hidden'))closeStoryForm()});
$('editBookBtn').onclick=()=>bookForm(current());
$('bookStatus').onchange=()=>{const b=current();if(!b)return;b.status=$('bookStatus').value;save();drawLibrary();toast('Book status updated')};
function drawEditionControls(book){
 const selected=getActiveEdition(book);
 const defaultEdition=getDefaultEdition(book);
 $('editionSelect').innerHTML=book.editions.map(edition=>'<option value="'+esc(edition.id)+'" '+(edition.id===selected?.id?'selected':'')+'>'+esc(edition.name)+(edition.id===defaultEdition?.id?' · Default':'')+(edition.archivedAt?' · Archived — restore to open':'')+'</option>').join('');
 $('editionDescription').textContent=selected?.description||'No edition description.';
 $('editionDefaultLabel').textContent=selected?.id===defaultEdition?.id?'Default opening edition':'Current edition';
 $('archiveEditionBtn').textContent=selected?.archivedAt?'Restore edition':'Archive edition';
 $('archiveEditionBtn').disabled=book.editions.filter(edition=>!edition.archivedAt).length<=1&&!selected?.archivedAt;
 $('setDefaultEditionBtn').disabled=!selected||selected.archivedAt||selected.id===defaultEdition?.id;
 $('deleteEditionBtn').disabled=book.editions.length<=1;
}
$('editionSelect').onchange=()=>{
 const book=current();if(!book)return;
 saveChapter();
 const targetEdition=book.editions.find(edition=>edition.id===$('editionSelect').value);
 if(!targetEdition){drawEditionControls(book);return}
 if(targetEdition.archivedAt){
  if(!confirm('Restore “'+targetEdition.name+'” and open it?')){drawEditionControls(book);return}
  const restored=restoreEdition(book,targetEdition.id);
  if(restored.error){toast(restored.error);drawEditionControls(book);return}
 }
 const result=switchEdition(book,targetEdition.id);
 if(result.error){toast(result.error);drawEditionControls(book);return}
 const edition=result.edition;
 if(!edition.chapters.length)edition.chapters.push({id:uid(),title:'Chapter 1',text:''});
 chapterId=edition.chapters[0].id;
 save();drawEditionControls(book);drawBookOverview(book);drawChapters();refreshVihaanContext();
 toast('Opened '+edition.name);
};
$('createEditionBtn').onclick=()=>{
 const book=current();if(!book)return;
 const name=prompt('Name for the new edition:','Revised Edition');if(name===null)return;
 const description=prompt('Optional edition description:','')||'';
 const result=createEdition(book,{name,description},prefix=>uid());
 if(result.error){toast(result.error);return}
 result.edition.chapters.push({id:uid(),title:'Chapter 1',text:''});
 chapterId=result.edition.chapters[0].id;
 save();drawEditionControls(book);drawBookOverview(book);drawChapters();refreshVihaanContext();
 toast('Created '+result.edition.name);
};
$('renameEditionBtn').onclick=()=>{
 const book=current(),edition=activeEdition();if(!book||!edition)return;
 const name=prompt('Edition name:',edition.name);if(name===null)return;
 const description=prompt('Edition description:',edition.description||'');if(description===null)return;
 const result=renameEdition(book,edition.id,{name,description});
 if(result.error){toast(result.error);return}
 save();drawEditionControls(book);drawBookOverview(book);toast('Edition details updated');
};
$('setDefaultEditionBtn').onclick=()=>{
 const book=current(),edition=activeEdition();if(!book||!edition)return;
 const result=setDefaultEdition(book,edition.id);
 if(result.error){toast(result.error);return}
 save();drawEditionControls(book);toast(edition.name+' will open by default');
};
$('archiveEditionBtn').onclick=()=>{
 const book=current(),edition=activeEdition();if(!book||!edition)return;
 if(edition.archivedAt){
  const result=restoreEdition(book,edition.id);
  if(result.error){toast(result.error);return}
  switchEdition(book,edition.id);
 }else{
  if(!confirm('Archive “'+edition.name+'”? Its chapters will be kept, but the edition will become read-only until restored.'))return;
  const result=archiveEdition(book,edition.id);
  if(result.error){toast(result.error);return}
 }
 const selected=activeEdition(book);
 if(!selected.chapters.length)selected.chapters.push({id:uid(),title:'Chapter 1',text:''});
 chapterId=selected.chapters[0].id;
 save();drawEditionControls(book);drawBookOverview(book);drawChapters();refreshVihaanContext();
 toast(edition.archivedAt?'Edition restored':'Edition archived');
};
$('deleteEditionBtn').onclick=()=>{
 const book=current(),edition=activeEdition();if(!book||!edition)return;
 if(book.editions.length<=1){toast('A book must keep at least one edition.');return}
 if(!confirm('Permanently delete “'+edition.name+'” and its '+edition.chapters.length+' chapter(s)? This cannot be undone.'))return;
 const result=deleteEdition(book,edition.id);
 if(result.error){toast(result.error);return}
 const selected=activeEdition(book);
 if(!selected.chapters.length)selected.chapters.push({id:uid(),title:'Chapter 1',text:''});
 chapterId=selected.chapters[0].id;
 save();drawEditionControls(book);drawBookOverview(book);drawChapters();refreshVihaanContext();
 toast('Edition deleted');
};
$('vihaanFab').onclick=()=>{saveChapter();refreshVihaanContext();$('vihaanPanel').classList.toggle('open')};$('vihaanClose').onclick=()=>$('vihaanPanel').classList.remove('open');
$('deleteBookBtn').onclick=()=>{if(confirm('Delete this story and its local notes?')){contextManager.leave();data.books=data.books.filter(b=>b.id!==bookId);save();$('bookView').classList.add('hidden');$('libraryView').classList.remove('hidden');drawLibrary()}};
$('addChapterBtn').onclick=()=>{saveChapter();const b=current(),c={id:uid(),title:'Chapter '+(b.chapters.length+1),text:''};b.chapters.push(c);chapterId=c.id;save();drawChapters()};
$('deleteChapterBtn').onclick=()=>{const b=current(),c=activeChapter();if(!b||!c)return;if(!confirm('Permanently delete “'+c.title+'”? This chapter text cannot be recovered from the app.'))return;saveChapter();const index=b.chapters.findIndex(x=>x.id===chapterId);b.chapters=b.chapters.filter(x=>x.id!==chapterId);chapterId=b.chapters.length?b.chapters[Math.min(index,b.chapters.length-1)].id:null;save();drawChapters();toast('Chapter deleted')};
$('importChapterBtn').onclick=()=>{const b=current();if(!b){alert('Open a story first.');return}$('chapterFileInput').click()};
$('chapterFileInput').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;const btn=$('importChapterBtn');try{btn.disabled=true;btn.textContent='Loading…';const extracted=await extractDocument(file,esc);const isHtml=/<(p|div|h[1-6]|br|ul|ol|blockquote)\b/i.test(extracted);const doc=new DOMParser().parseFromString(String(extracted),'text/html');const plain=isHtml?(doc.body?.innerText||doc.body?.textContent||''):String(extracted);if(!plain.trim())throw Error('No readable text was found in this document. Scanned PDFs need OCR first.');const suggested=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();const title=prompt('Chapter title:',suggested||'Imported chapter');if(title===null||!title.trim())return;const html=isHtml?safeHtml(extracted):plainToHtml(extracted);saveChapter();const b=current();const chapter={id:uid(),title:title.trim(),text:html,sourceName:file.name};b.chapters.push(chapter);chapterId=chapter.id;save();drawChapters();$('writeMode').click();toast('Document imported as a new chapter')}catch(err){alert('Chapter import failed: '+(err?.message||String(err)))}finally{btn.disabled=false;btn.textContent='Import document';e.target.value=''}};
$('writeMode').onclick=()=>{$('chapterEditor').classList.remove('hidden');$('editorToolbar').classList.remove('hidden');$('readingPane').classList.add('hidden');$('writeMode').classList.add('active');$('readMode').classList.remove('active')};
$('readMode').onclick=()=>{saveChapter();$('readingPane').innerHTML=safeHtml($('chapterEditor').innerHTML);$('chapterEditor').classList.add('hidden');$('readingPane').classList.remove('hidden');$('editorToolbar').classList.add('hidden');$('readMode').classList.add('active');$('writeMode').classList.remove('active')};
$('bibleBtn').onclick=()=>{saveChapter();$('workspace').classList.add('hidden');$('notesView').classList.add('hidden');$('plannerView').classList.add('hidden');$('bibleView').classList.remove('hidden');drawSheets()};
function drawSheets(){const b=current();$('sheetTabs').innerHTML=sheets.map(n=>'<button data-sheet="'+esc(n)+'" class="'+(n===sheet?'active':'')+'">'+esc(n)+'</button>').join('');document.querySelectorAll('[data-sheet]').forEach(el=>el.onclick=()=>{saveSheet();sheet=el.dataset.sheet;drawSheets()});$('sheetLabel').textContent=sheet;$('sheetText').value=b.bible?.[sheet]||''}
function saveSheet(){const book=current();if(!book)return;if(!book.bible||typeof book.bible!=='object'||Array.isArray(book.bible))book.bible={};const sheetName=$('sheetLabel').textContent.trim();book.bible[sheetName]=$('sheetText').value;save();drawBookOverview(book)}
function drawNotes(){const b=current();$('notesList').innerHTML=(b.notes||[]).length?b.notes.map(n=>'<article class="card"><div class="row" style="justify-content:space-between"><strong>Note #'+n.number+' · '+esc(n.title)+'</strong><span class="muted small">'+esc(n.status)+'</span></div><p class="muted small">'+esc(n.reference||'No reference')+'</p><p>'+esc(n.likedElement||'')+'</p><p>'+esc(n.application||'')+'</p><select data-note-status="'+esc(n.id)+'"><option value="proposed">Proposed</option><option value="approved">Approved</option><option value="in-progress">In Progress</option><option value="used">Used</option><option value="rejected">Rejected</option></select></article>').join(''):'<div class="empty">No notes yet. Save inspiration and creative decisions here.</div>';document.querySelectorAll('[data-note-status]').forEach(el=>{el.value=b.notes.find(n=>n.id===el.dataset.noteStatus)?.status||'proposed';el.onchange=()=>{const note=b.notes.find(n=>n.id===el.dataset.noteStatus);if(note){note.status=el.value;save()}}})}
function drawPlanner(){const b=current();$('plannerList').innerHTML=(b.planner?.items||[]).length?b.planner.items.map(item=>'<article class="card"><strong>'+esc(item.title)+'</strong><p class="muted small">'+esc(item.description||'')+'</p><div class="row"><select data-plan-status="'+esc(item.id)+'"><option value="planned">Planned</option><option value="in-progress">In Progress</option><option value="completed">Completed</option></select><button class="danger" data-plan-delete="'+esc(item.id)+'">Remove</button></div></article>').join(''):'<div class="empty">Your book planner is empty.</div>';document.querySelectorAll('[data-plan-status]').forEach(el=>{const item=b.planner.items.find(x=>x.id===el.dataset.planStatus);el.value=item?.status||'planned';el.onchange=()=>{if(item){item.status=el.value;save()}}});document.querySelectorAll('[data-plan-delete]').forEach(el=>el.onclick=()=>{b.planner.items=b.planner.items.filter(x=>x.id!==el.dataset.planDelete);save();drawPlanner()})}
$('notesBtn').onclick=()=>{saveChapter();$('workspace').classList.add('hidden');$('bibleView').classList.add('hidden');$('plannerView').classList.add('hidden');$('notesView').classList.remove('hidden');drawNotes()};$('closeNotes').onclick=()=>{$('notesView').classList.add('hidden');$('workspace').classList.remove('hidden')};$('addNoteBtn').onclick=()=>{const b=current();if(!b)return;const note=addBookNote(b,{title:$('noteTitle').value,reference:$('noteReference').value,likedElement:$('noteLiked').value,application:$('noteApplication').value,status:'proposed'});if(!note.title.trim()&&!note.likedElement.trim()&&!note.application.trim()){b.notes.pop();return toast('Add some note details first')}save();['noteTitle','noteReference','noteLiked','noteApplication'].forEach(id=>$(id).value='');drawNotes();toast('Note #'+note.number+' saved')};
$('plannerBtn').onclick=()=>{saveChapter();$('workspace').classList.add('hidden');$('bibleView').classList.add('hidden');$('notesView').classList.add('hidden');$('plannerView').classList.remove('hidden');drawPlanner()};$('closePlanner').onclick=()=>{$('plannerView').classList.add('hidden');$('workspace').classList.remove('hidden')};$('addPlannerBtn').onclick=()=>{const b=current();if(!b)return;const item=addPlannerItem(b,{title:$('plannerTitle').value,description:$('plannerDescription').value});if(!item.title.trim()){b.planner.items.pop();return toast('Enter a task title')}save();$('plannerTitle').value='';$('plannerDescription').value='';drawPlanner();toast('Planner item added')};
$('saveDailyGoal').onclick=()=>{const mode=$('dailyMode').value,target=Math.max(1,Number($('dailyTarget').value)||500);goals.dailySettings={...goals.dailySettings,mode,target};const today=goals.dailyHistory.find(x=>x.date===new Date().toLocaleDateString('en-CA'));if(today&&mode!=='random')today.target=target;saveGoals(goals);drawGoalWidgets();$('dailyGoalStatus').textContent='Daily challenge settings saved.';toast('Daily goal saved')};$('dailyMode').onchange=()=>{const random=$('dailyMode').value==='random';$('dailyTarget').disabled=random};

const {refreshVihaanContext}=initVihaanAssistant({data,current,activeChapter,saveChapter,$,sheets,plainText,safeHtml,toast,countWords});

initDirectChat({data,$,esc,setSection});

$('uploadCoverBtn').onclick=()=>$('coverInput').click();
$('removeCoverBtn').onclick=()=>{const b=current();if(!b)return;b.cover='';save();openBook(b.id);drawLibrary();toast('Cover removed')};
$('coverInput').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;if(!file.type.startsWith('image/')){alert('Choose an image file.');return}try{const img=new Image(),url=URL.createObjectURL(file);await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url});const c=document.createElement('canvas'),scale=Math.min(1,900/Math.max(img.width,img.height));c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);current().cover=c.toDataURL('image/jpeg',.82);save();openBook(bookId);drawLibrary();toast('Cover updated')}catch(err){alert('Could not load that image.')}finally{e.target.value=''}};
$('editorToolbar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;$('chapterEditor').focus();if(b.dataset.cmd)document.execCommand(b.dataset.cmd,false,null);if(b.dataset.block)document.execCommand('formatBlock',false,b.dataset.block);saveChapter();countWords()});

$('sheetText').addEventListener('input',saveSheet);$('saveSheet').onclick=()=>{saveSheet();toast('Story Bible saved')};
$('closeBible').onclick=()=>{$('bibleView').classList.add('hidden');$('workspace').classList.remove('hidden')};
initImportExport({data,$,esc,sheets,normalizeLibrary,extractDocument,downloadBackup,validateBackupPayload,remapConflictingIds,validBackupBook,plainToHtml,safeHtml,save,drawLibrary,drawHome,openBook,uid,toast,setKind:value=>{kind=value}});
window.addEventListener('beforeunload',save);
initApiKeySettings({$,toast});
$('aiChat').classList.add('chat-hidden');document.querySelector('.ai-composer')?.classList.add('chat-hidden');$('vihaanSpear').onclick=()=>{$('aiChat').classList.remove('chat-hidden');document.querySelector('.ai-composer')?.classList.remove('chat-hidden');$('vihaanSpear').classList.add('hidden');$('aiMessage').focus()};
$('dailyTarget').disabled=$('dailyMode').value==='random';
drawLibrary();
setSection('home');
})().catch(error=>{
 console.error('StoryForge could not safely load saved data:',error);
 const status=document.getElementById('saveStatus');
 if(status)status.textContent=error?.message||'StoryForge could not load saved data. Your stored data has not been intentionally cleared.';
});

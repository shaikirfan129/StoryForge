(()=>{'use strict';
const KEY='storyforge.library.v1',sheets=['Identity','Characters','World & Lore','Timeline','Relationships','Plot Threads','Locations','Rules & Systems','Voice & Style','Themes','Author Decisions','Open Questions'];
let data=load(),kind='standalone',bookId=null,chapterId=null,sheet=sheets[0],deferredInstall=null;
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function load(){try{const x=JSON.parse(localStorage.getItem(KEY));if(x&&Array.isArray(x.books))return x}catch(e){}return {books:[]}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(data));$('saveStatus').textContent='Saved · '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}catch(e){$('saveStatus').textContent='Storage full — export a backup'}}
function current(){return data.books.find(b=>b.id===bookId)}
function activeChapter(){return current()?.chapters.find(c=>c.id===chapterId)}
function toast(msg){$('toast').textContent=msg;$('toast').style.display='block';setTimeout(()=>$('toast').style.display='none',1800)}
let activeSection='home';
function setSection(name){
 if(name==='library'&&$('bookView').classList.contains('hidden')===false){saveChapter();$('bookView').classList.add('hidden');}
 if(name!=='library'&&!$('bookView').classList.contains('hidden')){saveChapter();$('bookView').classList.add('hidden');}
 if(name!=='library'&&$('bibleView').classList.contains('hidden')===false){saveSheet();$('bibleView').classList.add('hidden');$('workspace').classList.remove('hidden');}
 activeSection=name;
 ['home','library','ai','account'].forEach(key=>$(key+'View').classList.toggle('hidden',key!==name));
 document.querySelectorAll('[data-nav]').forEach(btn=>{const on=btn.dataset.nav===name;btn.classList.toggle('active',on);if(on)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current')});
 if(name==='home')drawHome();
 if(name==='library')drawLibrary();
}
function drawHome(){
 const books=[...data.books].reverse();
 const chapters=books.reduce((n,b)=>n+(b.chapters?.length||0),0);
 const words=books.reduce((n,b)=>n+(b.chapters||[]).reduce((m,c)=>m+((String(c.text||'').replace(/<[^>]*>/g,' ').trim().match(/\S+/g)||[]).length),0),0);
 $('homeBookCount').textContent=books.length;$('homeChapterCount').textContent=chapters;$('homeWordCount').textContent=words.toLocaleString();
 $('homeRecent').innerHTML=books.length?books.slice(0,4).map(b=>'<div class="home-book" data-home-open="'+esc(b.id)+'"><div class="home-book-cover">'+(b.cover?coverMarkup(b.cover):esc(b.title))+'</div><div style="min-width:0;flex:1"><strong>'+esc(b.title)+'</strong><div class="muted small">'+(b.chapters?.length||0)+' chapter(s) · '+esc(b.author||'')+'</div></div><span class="muted">›</span></div>').join(''):'<div class="empty">Your stories will appear here. Create your first story to get started.</div>';
 document.querySelectorAll('[data-home-open]').forEach(el=>el.onclick=()=>{setSection('library');openBook(el.dataset.homeOpen)});
}
document.querySelectorAll('[data-nav]').forEach(btn=>btn.addEventListener('click',()=>setSection(btn.dataset.nav)));
$('homeNewBtn').onclick=()=>{kind='standalone';setSection('library');bookForm()};
$('homeLibraryBtn').onclick=()=>setSection('library');
$('homeAiBtn').onclick=()=>setSection('ai');
$('aiKeyBtn').onclick=()=>$('apiKeyBtn').click();
$('accountKeyBtn').onclick=()=>$('apiKeyBtn').click();
$('accountBackupBtn').onclick=()=>$('exportBtn').click();
$('accountImportBtn').onclick=()=>{setSection('library');$('importBtn').click()};

function drawLibrary(){ $('libraryTitle').textContent=kind==='series'?'Series':'Standalone books';document.querySelectorAll('[data-kind]').forEach(b=>b.classList.toggle('active',b.dataset.kind===kind));const books=data.books.filter(b=>b.kind===kind);$('bookGrid').innerHTML=books.length?books.map(b=>'<article class="book" data-open="'+esc(b.id)+'" role="button" tabindex="0" aria-label="Open '+esc(b.title)+'"><div class="cover">'+(b.cover?coverMarkup(b.cover):esc(b.title))+'</div><div class="bookinfo"><strong>'+esc(b.title)+'</strong><span class="muted small">'+esc(b.author||'')+'</span><div class="muted small">'+(b.chapters?.length||0)+' chapter(s)</div></div></article>').join(''):'<div class="empty" style="grid-column:1/-1">No '+(kind==='series'?'series':'books')+' yet.<br>Create one to start writing.</div>'}
// Delegated library activation: works for taps on the cover, title, image, or card background.
$('bookGrid').addEventListener('click',event=>{const card=event.target.closest('[data-open]');if(!card||!$('bookGrid').contains(card))return;event.preventDefault();openBook(card.dataset.open)});
$('bookGrid').addEventListener('keydown',event=>{if(event.key!=='Enter'&&event.key!==' ')return;const card=event.target.closest('[data-open]');if(!card||!$('bookGrid').contains(card))return;event.preventDefault();openBook(card.dataset.open)});
function openBook(id){chapterAudio.stop('Story opened. Ready to read a chapter.');bookId=id;const b=current();if(!b)return;$('vihaanFab').classList.add('visible');$('vihaanPanel').classList.remove('open');$('libraryView').classList.add('hidden');$('bookView').classList.remove('hidden');$('bookTitle').textContent=b.title;$('bookSynopsis').textContent=b.synopsis||'No description yet.';$('bookKind').textContent=b.kind==='series'?'SERIES':'STANDALONE';$('bookCover').innerHTML=b.cover?coverMarkup(b.cover):esc(b.title); $('workspace').classList.remove('hidden');$('bibleView').classList.add('hidden');if(!Array.isArray(b.chapters))b.chapters=[];if(!b.chapters.length)b.chapters.push({id:uid(),title:'Chapter 1',text:''});chapterId=b.chapters[0].id;drawChapters();refreshVihaanContext()}
function uid(){return 'id_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7)}
function drawChapters(){chapterAudio.stop('Chapter changed. Ready to read the selected chapter.');const b=current(),c=activeChapter();$('chapterList').innerHTML=b.chapters.map(x=>'<button data-chapter="'+x.id+'" class="'+(x.id===chapterId?'active':'')+'">'+esc(x.title)+'</button>').join('');document.querySelectorAll('[data-chapter]').forEach(el=>el.onclick=()=>{saveChapter();chapterId=el.dataset.chapter;drawChapters()});$('chapterTitle').textContent=c?.title||'Chapter';setEditorContent(c?.text||'');$('readingPane').innerHTML=safeHtml(c?.text||'');countWords()}
function countWords(){const t=$('chapterEditor').innerText.trim();$('wordCount').textContent=(t?t.split(/\s+/).length:0)+' words'}
function saveChapter(){const c=activeChapter();if(c){c.text=$('chapterEditor').innerHTML;save()}}
$('chapterEditor').addEventListener('input',()=>{saveChapter();$('readingPane').innerHTML=safeHtml($('chapterEditor').innerHTML);countWords()});

const chapterAudio=StoryForgeChapterAudio.init({getHtml:()=> $('chapterEditor').innerHTML,saveChapter,plainText});
$('backBtn').onclick=()=>{saveChapter();$('vihaanFab').classList.remove('visible');$('vihaanPanel').classList.remove('open');$('bookView').classList.add('hidden');$('libraryView').classList.remove('hidden');drawLibrary()};
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;drawLibrary()});
$('clearLibraryBtn').onclick=()=>{if(!data.books.length){toast('Library is already empty');return}$('clearDataCount').textContent=data.books.length+' book(s) and all their chapters';$('clearDataStep1').classList.remove('hidden');$('clearDataStep2').classList.add('hidden');$('clearDataDialog').showModal()};
$('clearDataCancel').onclick=()=>$('clearDataDialog').close();$('clearDataCancelFinal').onclick=()=>$('clearDataDialog').close();
$('clearDataContinue').onclick=()=>{$('clearDataStep1').classList.add('hidden');$('clearDataStep2').classList.remove('hidden')};
$('clearDataFinal').onclick=()=>{chapterAudio.stop('Library cleared.');data.books=[];bookId=null;chapterId=null;save();$('bookView').classList.add('hidden');$('libraryView').classList.remove('hidden');$('vihaanFab').classList.remove('visible');$('vihaanPanel').classList.remove('open');drawLibrary();drawHome();$('clearDataDialog').close();toast('Library data cleared')};
$('newBookBtn').onclick=()=>bookForm();
function bookForm(b){const title=prompt('Story title:',b?.title||'');if(title===null||!title.trim())return;const synopsis=prompt('Short description (optional):',b?.synopsis||'')??'';const author=prompt('Author name (optional):',b?.author||'')??'';if(b){b.title=title.trim();b.synopsis=synopsis;b.author=author;save();openBook(b.id)}else{const item={id:uid(),title:title.trim(),synopsis,author,kind,chapters:[{id:uid(),title:'Chapter 1',text:''}],bible:Object.fromEntries(sheets.map(s=>[s,'']))};data.books.push(item);save();openBook(item.id)}}
$('editBookBtn').onclick=()=>bookForm(current());
$('vihaanFab').onclick=()=>{saveChapter();refreshVihaanContext();$('vihaanPanel').classList.toggle('open')};$('vihaanClose').onclick=()=>$('vihaanPanel').classList.remove('open');
$('deleteBookBtn').onclick=()=>{if(confirm('Delete this story and its local notes?')){data.books=data.books.filter(b=>b.id!==bookId);save();$('bookView').classList.add('hidden');$('libraryView').classList.remove('hidden');drawLibrary()}};
$('addChapterBtn').onclick=()=>{saveChapter();const b=current(),c={id:uid(),title:'Chapter '+(b.chapters.length+1),text:''};b.chapters.push(c);chapterId=c.id;save();drawChapters()};
$('deleteChapterBtn').onclick=()=>{const b=current(),c=activeChapter();if(!b||!c)return;if(!confirm('Permanently delete “'+c.title+'”? This chapter text cannot be recovered from the app.'))return;saveChapter();const index=b.chapters.findIndex(x=>x.id===chapterId);b.chapters=b.chapters.filter(x=>x.id!==chapterId);chapterId=b.chapters.length?b.chapters[Math.min(index,b.chapters.length-1)].id:null;save();drawChapters();toast('Chapter deleted')};
$('importChapterBtn').onclick=()=>{const b=current();if(!b){alert('Open a story first.');return}$('chapterFileInput').click()};
$('chapterFileInput').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;const btn=$('importChapterBtn');try{btn.disabled=true;btn.textContent='Loading…';const extracted=await extractDocument(file);const isHtml=/<(p|div|h[1-6]|br|ul|ol|blockquote)\b/i.test(extracted);const doc=new DOMParser().parseFromString(String(extracted),'text/html');const plain=isHtml?(doc.body?.innerText||doc.body?.textContent||''):String(extracted);if(!plain.trim())throw Error('No readable text was found in this document. Scanned PDFs need OCR first.');const suggested=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();const title=prompt('Chapter title:',suggested||'Imported chapter');if(title===null||!title.trim())return;const html=isHtml?safeHtml(extracted):plainToHtml(extracted);saveChapter();const b=current();const chapter={id:uid(),title:title.trim(),text:html,sourceName:file.name};b.chapters.push(chapter);chapterId=chapter.id;save();drawChapters();$('writeMode').click();toast('Document imported as a new chapter')}catch(err){alert('Chapter import failed: '+(err?.message||String(err)))}finally{btn.disabled=false;btn.textContent='Import document';e.target.value=''}};
$('writeMode').onclick=()=>{$('chapterEditor').classList.remove('hidden');$('editorToolbar').classList.remove('hidden');$('readingPane').classList.add('hidden');$('writeMode').classList.add('active');$('readMode').classList.remove('active')};
$('readMode').onclick=()=>{saveChapter();$('readingPane').innerHTML=safeHtml($('chapterEditor').innerHTML);$('chapterEditor').classList.add('hidden');$('readingPane').classList.remove('hidden');$('editorToolbar').classList.add('hidden');$('readMode').classList.add('active');$('writeMode').classList.remove('active')};
$('bibleBtn').onclick=()=>{saveChapter();$('workspace').classList.add('hidden');$('bibleView').classList.remove('hidden');drawSheets()};
function drawSheets(){const b=current();$('sheetTabs').innerHTML=sheets.map(n=>'<button data-sheet="'+esc(n)+'" class="'+(n===sheet?'active':'')+'">'+esc(n)+'</button>').join('');document.querySelectorAll('[data-sheet]').forEach(el=>el.onclick=()=>{saveSheet();sheet=el.dataset.sheet;drawSheets()});$('sheetLabel').textContent=sheet;$('sheetText').value=b.bible?.[sheet]||''}
function saveSheet(){const b=current();b.bible=b.bible||{};b.bible[sheet]=$('sheetText').value;save()}

let vihaanResult='',vihaanRange=null,vihaanSelection='';

let vihaanBibleDraft=null;
const vihaanAgent=StoryForge.Vihaan.create({getBook:()=>current(),getChapter:()=>activeChapter(),getApiKey:()=>StoryForgeApiKeyStorage.get(),getModel:()=>$('vihaanModel').value,getSheets:()=>sheets,toPlainText:plainText});
async function buildVihaanBible(){
 const b=current();if(!b)return;
 saveChapter();refreshVihaanContext();
 const buttons=['vihaanBuildBible','vihaanApplyBible','vihaanSuggest','vihaanContinue','vihaanImprove','vihaanAsk'];buttons.forEach(id=>$(id).disabled=true);
 $('vihaanStatus').textContent='Vihaan is reading the manuscript and preparing a Story Bible draft…';
 $('vihaanBiblePreview').style.display='none';vihaanBibleDraft=null;
 try{
  const result=await vihaanAgent.buildStoryBible();
  vihaanBibleDraft=result.draft;
  $('vihaanBiblePreview').textContent=sheets.map(name=>'## '+name+'\n'+(vihaanBibleDraft[name]||'(No evidence found in the available chapters.)')).join('\n\n');
  $('vihaanBiblePreview').style.display='block';$('vihaanApplyBible').disabled=false;
  $('vihaanStatus').textContent='Vihaan prepared a draft: '+result.filled+' section(s) contain information from '+result.chapters+' chapter(s). '+result.protectedCount+' existing section(s) will be protected.';
 }catch(err){$('vihaanStatus').textContent='Vihaan could not build the Story Bible: '+(err?.message||String(err))}
 finally{buttons.forEach(id=>$(id).disabled=false);if(!vihaanBibleDraft)$('vihaanApplyBible').disabled=true}
}
$('vihaanBuildBible').onclick=buildVihaanBible;
$('vihaanApplyBible').onclick=()=>{
 if(!vihaanBibleDraft)return;
 const b=current();if(!b)return;b.bible=b.bible||{};
 let added=0,protectedCount=0;
 sheets.forEach(name=>{
  if(String(b.bible[name]||'').trim()){protectedCount++;return}
  if(vihaanBibleDraft[name]){b.bible[name]=vihaanBibleDraft[name];added++}
 });
 save();drawSheets();refreshVihaanContext();
 $('vihaanStatus').textContent='Story Bible saved. '+added+' empty section(s) filled; '+protectedCount+' existing section(s) left untouched. Review the notes in the Story Bible.';
 $('vihaanBiblePreview').style.display='none';$('vihaanApplyBible').disabled=true;vihaanBibleDraft=null;
};

function plainText(html){const d=new DOMParser().parseFromString(String(html||''),'text/html');return (d.body?.textContent||'').trim()}
function refreshVihaanContext(){
 const b=current();if(!b)return;saveChapter();
 const bible=b.bible||{},chapterCount=(b.chapters||[]).length;
 const totalWords=(b.chapters||[]).reduce((n,c)=>n+((plainText(c.text).match(/\S+/g)||[]).length),0);
 const filled=Object.keys(bible).filter(k=>String(bible[k]||'').trim()).length;$('vihaanContext').textContent='BOOK LOCKED: '+b.title+' · '+chapterCount+' chapter(s) · '+totalWords.toLocaleString()+' words · '+filled+'/'+sheets.length+' Bible sections with notes. '+(filled?'Vihaan uses this book’s Bible and chapter text as context.':'Your Story Bible is empty. Build it from the existing chapters first.');$('vihaanBuildBible').style.display=filled===sheets.length?'none':'block';
}
async function runVihaan(mode){
 saveChapter();refreshVihaanContext();
 const ids=['vihaanSuggest','vihaanContinue','vihaanImprove','vihaanAsk'];ids.forEach(id=>$(id).disabled=true);
 $('vihaanStatus').textContent='Vihaan is thinking…';
 $('vihaanOutput').style.display='none';$('vihaanInsert').disabled=true;$('vihaanCopy').disabled=true;vihaanResult='';
 try{
  const selected=window.getSelection()?.toString().trim()||vihaanSelection;
  const result=await vihaanAgent.run(mode,$('vihaanPrompt').value,selected);
  vihaanResult=result.content;
  $('vihaanOutput').textContent=vihaanResult;$('vihaanOutput').style.display='block';$('vihaanInsert').disabled=false;$('vihaanCopy').disabled=false;
  $('vihaanStatus').textContent='Vihaan finished · '+result.capability+' capability · '+result.model+'. Review before inserting.';
 }catch(err){$('vihaanStatus').textContent='Vihaan could not complete the request: '+(err?.message||String(err))}
 finally{ids.forEach(id=>$(id).disabled=false)}
}
$('vihaanSuggest').onclick=()=>runVihaan('suggest');
$('vihaanContinue').onclick=()=>runVihaan('continue');
$('vihaanImprove').onclick=()=>{vihaanSelection=window.getSelection()?.toString().trim()||'';if(!vihaanSelection){$('vihaanStatus').textContent='Select a passage in the editor first.';return}runVihaan('improve')};
$('vihaanAsk').onclick=()=>runVihaan('ask');
$('vihaanCopy').onclick=()=>{if(vihaanResult)navigator.clipboard?.writeText(vihaanResult).then(()=>toast('Vihaan response copied')).catch(()=>toast('Clipboard unavailable'))};
$('vihaanInsert').onclick=()=>{
 if(!vihaanResult)return;const editor=$('chapterEditor');if(editor.classList.contains('hidden'))$('writeMode').click();editor.focus();
 const sel=window.getSelection();if(vihaanRange){sel.removeAllRanges();sel.addRange(vihaanRange)}
 if(sel&&sel.rangeCount&&editor.contains(sel.anchorNode)){const range=sel.getRangeAt(0);range.deleteContents();const p=document.createElement('p');p.textContent=vihaanResult;range.insertNode(p);range.setStartAfter(p);range.collapse(true);sel.removeAllRanges();sel.addRange(range)}
 else{const p=document.createElement('p');p.textContent=vihaanResult;editor.appendChild(p)}
 saveChapter();countWords();$('readingPane').innerHTML=safeHtml(editor.innerHTML);toast('Inserted into chapter');$('vihaanPanel').classList.remove('open');vihaanResult='';$('vihaanOutput').style.display='none';$('vihaanInsert').disabled=true;
};
$('chapterEditor').addEventListener('mouseup',()=>{const sel=window.getSelection();if(sel?.rangeCount&&$('chapterEditor').contains(sel.anchorNode))vihaanRange=sel.getRangeAt(0).cloneRange()});
$('chapterEditor').addEventListener('keyup',()=>{const sel=window.getSelection();if(sel?.rangeCount&&$('chapterEditor').contains(sel.anchorNode))vihaanRange=sel.getRangeAt(0).cloneRange()});

// Direct Vihaan chat in the AI tab. Uses existing local OpenRouter credentials.
const aiChatHistory=[];
function refreshAiBookOptions(){const select=$('aiBookSelect'),previous=select.value;select.innerHTML='<option value="">General conversation · no book selected</option>'+data.books.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.title)+'</option>').join('');if(data.books.some(b=>b.id===previous))select.value=previous;}
function addAiMessage(role,content){const chat=$('aiChat');const welcome=chat.querySelector('.chat-welcome');if(welcome)welcome.remove();const node=document.createElement('div');node.className='chat-message '+role;const name=document.createElement('span');name.className='chat-name';name.textContent=role==='user'?'YOU':'VIHAAN';node.appendChild(name);node.appendChild(document.createTextNode(content));chat.appendChild(node);chat.scrollTop=chat.scrollHeight;}
async function sendAiMessage(){const input=$('aiMessage'),message=input.value.trim();if(!message)return;const messageSent=message;const send=$('aiSend');send.disabled=true;input.value='';addAiMessage('user',message);aiChatHistory.push({role:'user',content:message});$('aiView').classList.add('thinking');$('aiPresence').textContent='Thinking…';
 try{const key=await StoryForgeApiKeyStorage.get();if(!key)throw new Error('Add your OpenRouter API key using the API key button above.');const chosen=data.books.find(b=>b.id===$('aiBookSelect').value);let context='No manuscript selected. This is a general conversation with the author. Be helpful as Vihaan, their writing partner.';if(chosen){const built=StoryForge.Forge.buildContext(chosen,null);context=built.text+'\n\nThe author selected this manuscript for context. Treat its Story Bible and chapters as canon reference.';}const transcript=aiChatHistory.slice(-16).map(m=>(m.role==='user'?'AUTHOR':'VIHAAN')+': '+m.content).join('\n\n');const result=await StoryForge.Forge.request({apiKey:key,model:'openai/gpt-4o-mini',task:'ask',context,instruction:'You are Vihaan, the author’s direct conversational writing partner. Speak naturally and warmly. Maintain continuity with the conversation transcript. Do not claim suggestions are canon.\n\nCONVERSATION:\n'+transcript});aiChatHistory.push({role:'assistant',content:result.content});addAiMessage('assistant',result.content);}
 catch(error){const message=error?.message||String(error);addAiMessage('assistant','I couldn’t respond: '+message);const last=aiChatHistory[aiChatHistory.length-1];if(last?.role==='user'&&last.content===messageSent)aiChatHistory.pop();}
 finally{$('aiView').classList.remove('thinking');$('aiPresence').textContent='Ready when you are';send.disabled=false;input.focus();}}
$('aiSend').onclick=sendAiMessage;$('aiMessage').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendAiMessage()}});$('aiBookSelect').onchange=()=>{const b=data.books.find(x=>x.id===$('aiBookSelect').value);$('aiPresence').textContent=b?'Context: '+b.title:'Ready when you are'};const originalSetSection=setSection;setSection=function(name){originalSetSection(name);if(name==='ai')refreshAiBookOptions()};



$('uploadCoverBtn').onclick=()=>$('coverInput').click();
$('removeCoverBtn').onclick=()=>{const b=current();if(!b)return;b.cover='';save();openBook(b.id);drawLibrary();toast('Cover removed')};
$('coverInput').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;if(!file.type.startsWith('image/')){alert('Choose an image file.');return}try{const img=new Image(),url=URL.createObjectURL(file);await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src=url});const c=document.createElement('canvas'),scale=Math.min(1,900/Math.max(img.width,img.height));c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);current().cover=c.toDataURL('image/jpeg',.82);save();openBook(bookId);drawLibrary();toast('Cover updated')}catch(err){alert('Could not load that image.')}finally{e.target.value=''}};
$('editorToolbar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;$('chapterEditor').focus();if(b.dataset.cmd)document.execCommand(b.dataset.cmd,false,null);if(b.dataset.block)document.execCommand('formatBlock',false,b.dataset.block);saveChapter();countWords()});

$('sheetText').addEventListener('input',saveSheet);$('saveSheet').onclick=()=>{saveSheet();toast('Story Bible saved')};
$('closeBible').onclick=()=>{$('bibleView').classList.add('hidden');$('workspace').classList.remove('hidden')};
$('exportBtn').onclick=()=>{const blob=new Blob([JSON.stringify({format:'storyforge-backup',version:1,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'});download(blob,'storyforge-backup.json')};
function download(blob,name){const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$('importBtn').onclick=()=>$('fileInput').click();
async function loadScript(src,globalName){if(window[globalName])return;await new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=()=>reject(Error('Document reader library could not load. Connect to the internet and retry.'));document.head.appendChild(el)})}
function plainToHtml(t){return String(t).split(/\r?\n/).map(line=>'<p>'+esc(line)+'</p>').join('')}
function safeHtml(html){
 const doc=new DOMParser().parseFromString(String(html),'text/html');
 const allowed=new Set(['P','BR','DIV','SPAN','B','STRONG','I','EM','U','S','DEL','H1','H2','H3','H4','BLOCKQUOTE','UL','OL','LI','A','IMG','HR','PRE','CODE']);
 const urlOk=(value,image=false)=>{try{const u=new URL(value,location.href);if(image&&u.protocol==='data:')return /^data:image\/(png|jpeg|webp|gif);base64,/i.test(value);return u.protocol==='https:'||u.protocol==='http:'||(!image&&u.protocol==='mailto:')}catch(_){return false}};
 [...doc.body.querySelectorAll('*')].forEach(el=>{
  if(!allowed.has(el.tagName)){el.replaceWith(...el.childNodes);return;}
  [...el.attributes].forEach(a=>{const n=a.name.toLowerCase();if((el.tagName==='A'&&n==='href'&&urlOk(a.value))||(el.tagName==='IMG'&&n==='src'&&urlOk(a.value,true))||(el.tagName==='IMG'&&['alt','width','height'].includes(n))||(el.tagName==='A'&&n==='title'))return;el.removeAttribute(a.name)});
  if(el.tagName==='A'){el.setAttribute('rel','noopener noreferrer');el.setAttribute('target','_blank')}
  if(el.tagName==='IMG'){el.setAttribute('loading','lazy');el.setAttribute('alt',el.getAttribute('alt')||'')}
 });
 return doc.body.innerHTML;
}
function safeCover(value){const v=String(value||'');if(/^data:image\/(png|jpeg|webp|gif);base64,/i.test(v)&&v.length<8000000)return v;try{const u=new URL(v);if(u.protocol==='https:'||u.protocol==='http:')return u.href}catch(_){}return ''}
function coverMarkup(value,cls='cover-image'){const src=safeCover(value);return src?'<img class="'+cls+'" src="'+esc(src)+'" alt="" loading="lazy">':''}
function validBackupBook(b){return !!b&&typeof b==='object'&&!Array.isArray(b)&&typeof b.id==='string'&&!!b.id&&typeof b.title==='string'&&Array.isArray(b.chapters)&&b.chapters.every(c=>c&&typeof c==='object'&&typeof c.id==='string'&&typeof c.title==='string'&&typeof c.text==='string')&&(b.bible==null||(typeof b.bible==='object'&&!Array.isArray(b.bible)))}
function setEditorContent(t){const raw=String(t||'');$('chapterEditor').innerHTML=/<(p|div|h[1-6]|ul|ol|blockquote|br)\b/i.test(raw)?safeHtml(raw):plainToHtml(raw)}
async function extractDocument(file){const ext=file.name.split('.').pop().toLowerCase();if(['txt','md','text'].includes(ext))return await file.text();if(['html','htm'].includes(ext)){const d=new DOMParser().parseFromString(await file.text(),'text/html');return d.body?.innerText||d.body?.textContent||''}if(ext==='rtf')return (await file.text()).replace(/\\par[d]?/g,'\n').replace(/\\'[0-9a-f]{2}/gi,' ').replace(/\\[a-z]+-?\d* ?/gi,'').replace(/[{}]/g,'').trim();if(ext==='docx'){await loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js','mammoth');return (await mammoth.convertToHtml({arrayBuffer:await file.arrayBuffer()})).value}if(ext==='pdf'){await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js','pdfjsLib');pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;let pages=[];for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),c=await p.getTextContent();pages.push(c.items.map(x=>x.str).join(' '))}return pages.join('\n\n')}if(ext==='odt'){await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js','JSZip');const zip=await JSZip.loadAsync(await file.arrayBuffer()),entry=zip.file('content.xml');if(!entry)throw Error('This ODT file has no content.xml document.');const xml=await entry.async('text'),doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw Error('The ODT document could not be parsed.');const ns='urn:oasis:names:tc:opendocument:xmlns:text:1.0';const blocks=[...doc.getElementsByTagNameNS(ns,'p'),...doc.getElementsByTagNameNS(ns,'h')].sort((a,b)=>a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);const html=blocks.map(el=>{const tag=el.localName==='h'?'h2':'p';return '<'+tag+'>'+esc(el.textContent||'')+'</'+tag+'>'}).join('');if(!html.trim())throw Error('No readable paragraphs found in this ODT.');return html}if(ext==='epub'){await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js','JSZip');const zip=await JSZip.loadAsync(await file.arrayBuffer()),container=await zip.file('META-INF/container.xml').async('text'),root=new DOMParser().parseFromString(container,'application/xml').querySelector('rootfile')?.getAttribute('full-path');if(!root)throw Error('EPUB package file not found');const opf=await zip.file(root).async('text'),doc=new DOMParser().parseFromString(opf,'application/xml'),base=root.includes('/')?root.slice(0,root.lastIndexOf('/')+1):'',manifest=new Map([...doc.querySelectorAll('manifest item')].map(x=>[x.getAttribute('id'),x.getAttribute('href')])),parts=[...doc.querySelectorAll('spine itemref')].map(x=>manifest.get(x.getAttribute('idref'))).filter(Boolean),out=[];for(const p of parts){const entry=zip.file(base+p);if(entry){const h=await entry.async('text'),d=new DOMParser().parseFromString(h,'text/html');out.push(d.body?.innerHTML||'')}}return out.join('\n')}throw Error('Supported formats: TXT, HTML, DOCX, PDF, EPUB, and RTF.')}
$('fileInput').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.name.toLowerCase().endsWith('.json')){const x=JSON.parse(await f.text()),incoming=x.data?.books||x.books;if(!Array.isArray(incoming)||!incoming.every(validBackupBook))throw Error('This backup contains invalid or incomplete story data. Nothing was imported. Your existing library has not been changed.');if(confirm('Merge '+incoming.length+' validated stories into this library? Existing stories will be kept.')){const usedBooks=new Set(data.books.map(b=>b.id)),usedChapters=new Set(data.books.flatMap(b=>(b.chapters||[]).map(c=>c.id)));const copies=incoming.map(source=>{const b=JSON.parse(JSON.stringify(source));if(usedBooks.has(b.id))b.id=uid();usedBooks.add(b.id);b.chapters.forEach(c=>{if(usedChapters.has(c.id))c.id=uid();usedChapters.add(c.id)});return b});data.books.push(...copies);save();drawLibrary();drawHome();toast('Imported '+copies.length+' validated stories')}return}const extracted=await extractDocument(f),html=/<(p|div|h[1-6]|br|ul|ol)\b/i.test(extracted),plain=html?new DOMParser().parseFromString(extracted,'text/html').body.innerText:extracted;if(!plain.trim())throw Error('No selectable text found. Scanned PDFs need OCR before import.');const title=f.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ');if(!confirm('Import "'+title+'"?\n\nPreview:\n'+plain.slice(0,1800)+'\n\nContinue?'))return;let parts=[{title:'Chapter 1',text:html?safeHtml(extracted):plainToHtml(plain)}];const matches=[...plain.matchAll(/(?:^|\n)\s*(chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b[^\n]*)/gim)];if(matches.length>1){parts=[];for(let i=0;i<matches.length;i++){const from=matches[i].index+(matches[i][0].startsWith('\n')?1:0),to=i+1<matches.length?matches[i+1].index:plain.length;parts.push({title:matches[i][1].trim(),text:plainToHtml(plain.slice(from,to).trim())})}}const item={id:uid(),title,author:'',synopsis:'Imported from '+f.name,kind:'standalone',chapters:parts.map(p=>({id:uid(),title:p.title,text:p.text})),bible:Object.fromEntries(sheets.map(x=>[x,''])),sourceName:f.name};data.books.push(item);save();kind='standalone';drawLibrary();openBook(item.id);toast('Imported '+parts.length+' chapter(s)')}catch(err){alert('Import failed: '+err.message)}finally{e.target.value=''}};
window.addEventListener('beforeunload',save);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('installBtn').classList.remove('hidden')});
$('installBtn').onclick=async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('installBtn').classList.add('hidden')};
if('serviceWorker'in navigator)window.addEventListener('load',async()=>{try{const reg=await navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'});await reg.update()}catch(err){console.warn('StoryForge update check failed',err)}});
$('apiKeyBtn').onclick=async()=>{const dialog=$('apiKeyDialog'),status=$('apiKeyStatus');$('apiKeyInput').value='';status.textContent='Checking storage…';dialog.showModal();try{const saved=await StoryForgeApiKeyStorage.get();status.textContent=saved?'✓ SAVED ON THIS DEVICE\nReady for an AI request. OpenRouter will validate the key when a request is sent.':'No API key saved yet.'}catch(err){status.textContent=err.message}};
$('apiKeyDialog').addEventListener('close',async()=>{try{$('accountKeyStatus').textContent=(await StoryForgeApiKeyStorage.get())?'An API key is saved on this device.':'No API key saved on this device.'}catch(err){$('accountKeyStatus').textContent=err.message}});
$('apiKeyForm').onsubmit=async e=>{e.preventDefault();const value=$('apiKeyInput').value.trim(),submit=$('apiKeyForm').querySelector('button[type="submit"]');if(!value){$('apiKeyStatus').textContent='Paste your OpenRouter API key first.';return}submit.disabled=true;submit.textContent='Saving…';$('apiKeyStatus').textContent='Saving key securely on this device…';try{await StoryForgeApiKeyStorage.set(value);const check=await StoryForgeApiKeyStorage.get();if(!check||check!==value)throw Error('The browser did not confirm the saved key. Please try again.');$('apiKeyStatus').classList.remove('pending');$('apiKeyStatus').textContent='✓ SAVED ON THIS DEVICE\nThe key was written and read back successfully. OpenRouter validation will occur when you send an AI request.';toast('Key saved on this device')}catch(err){$('apiKeyStatus').classList.add('pending');$('apiKeyStatus').textContent='✕ NOT SAVED\n'+(err?.message||String(err));toast('Key was not saved')}finally{submit.disabled=false;submit.textContent='Save key'}};
$('removeApiKeyBtn').onclick=async()=>{if(!confirm('Remove the saved OpenRouter API key from this device?'))return;try{await StoryForgeApiKeyStorage.remove();$('apiKeyInput').value='';$('apiKeyStatus').textContent='Key removed from this device.';toast('API key removed')}catch(err){$('apiKeyStatus').textContent=err.message}};
$('closeApiKeyBtn').onclick=()=>{$('apiKeyInput').value='';$('apiKeyDialog').close()};
drawLibrary();
setSection('home');
})();

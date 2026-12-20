export function initLibraryViews({data,$,esc,coverMarkup,setSection,openBook,getKind,setKind}){
function drawHome(){
 const books=[...data.books].reverse();
 const chapters=books.reduce((n,b)=>n+(b.chapters?.length||0),0);
 const words=books.reduce((n,b)=>n+(b.chapters||[]).reduce((m,c)=>m+((String(c.text||'').replace(/<[^>]*>/g,' ').trim().match(/\S+/g)||[]).length),0),0);
 $('homeBookCount').textContent=books.length;$('homeChapterCount').textContent=chapters;$('homeWordCount').textContent=words.toLocaleString();
 $('homeRecent').innerHTML=books.length?books.slice(0,4).map(b=>'<div class="home-book" data-home-open="'+esc(b.id)+'"><div class="home-book-cover">'+(b.cover?coverMarkup(b.cover,esc):esc(b.title))+'</div><div style="min-width:0;flex:1"><strong>'+esc(b.title)+'</strong><div class="muted small">'+(b.chapters?.length||0)+' chapter(s) · '+esc(b.author||'')+'</div></div><span class="muted">›</span></div>').join(''):'<div class="empty">Your stories will appear here. Create your first story to get started.</div>';
 document.querySelectorAll('[data-home-open]').forEach(el=>el.onclick=()=>{setSection('library');openBook(el.dataset.homeOpen)});
}
document.addEventListener('click',event=>{const btn=event.target.closest('[data-nav]');if(!btn)return;event.preventDefault();setSection(btn.dataset.nav)});
$('homeNewBtn').onclick=()=>{setKind('standalone');setSection('library');$('newBookBtn').click()};
$('homeLibraryBtn').onclick=()=>setSection('library');
$('homeAiBtn').onclick=()=>setSection('ai');
$('aiKeyBtn').onclick=()=>$('apiKeyBtn').click();
$('accountKeyBtn').onclick=()=>$('apiKeyBtn').click();
$('accountBackupBtn').onclick=()=>$('exportBtn').click();
$('accountImportBtn').onclick=()=>{setSection('library');$('importBtn').click()};

function drawLibrary(){ $('libraryTitle').textContent=getKind()==='series'?'Series':'Standalone books';document.querySelectorAll('[data-kind]').forEach(b=>b.classList.toggle('active',b.dataset.kind===getKind()));const books=data.books.filter(b=>b.kind===getKind());const groups=[['priority-1','Priority 1'],['priority-2','Priority 2'],['priority-3','Priority 3'],['idea-stage','Idea Stage'],['completed','Completed']];$('bookGrid').innerHTML=groups.map(([status,label])=>{const rows=books.filter(b=>(b.status||'priority-1')===status);return '<section style="grid-column:1/-1"><h3>'+label+'</h3><div class="grid">'+(rows.length?rows.map(b=>'<article class="book" data-open="'+esc(b.id)+'" role="button" tabindex="0" aria-label="Open '+esc(b.title)+'"><div class="cover">'+(b.cover?coverMarkup(b.cover,esc):esc(b.title))+'</div><div class="bookinfo"><strong>'+esc(b.title)+'</strong><span class="muted small">'+esc(b.author||'')+'</span><div class="muted small">'+(b.chapters?.length||0)+' chapter(s)</div></div></article>').join(''):'<div class="empty">No books in this section.</div>')+'</div></section>'}).join('')||'<div class="empty">No books yet.</div>'}
// Delegated library activation: works for taps on the cover, title, image, or card background.
$('bookGrid').addEventListener('click',event=>{const card=event.target.closest('[data-open]');if(!card||!$('bookGrid').contains(card))return;event.preventDefault();openBook(card.dataset.open)});
$('bookGrid').addEventListener('keydown',event=>{if(event.key!=='Enter'&&event.key!==' ')return;const card=event.target.closest('[data-open]');if(!card||!$('bookGrid').contains(card))return;event.preventDefault();openBook(card.dataset.open)});

return {drawHome,drawLibrary};
}

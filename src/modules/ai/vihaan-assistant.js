export function initVihaanAssistant({data,current,activeChapter,saveChapter,refreshVihaanContext,$,sheets,plainText,safeHtml,toast,countWords}){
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


return {refreshVihaanContext};
}

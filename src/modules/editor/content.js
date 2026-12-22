export function plainText(html){const doc=new DOMParser().parseFromString(String(html||''),'text/html');return (doc.body?.textContent||'').trim()}
export function plainToHtml(text,escapeHtml){return String(text).split(/\r?\n/).map(line=>'<p>'+escapeHtml(line)+'</p>').join('')}
export function safeHtml(html){
 const doc=new DOMParser().parseFromString(String(html),'text/html');
 const allowed=new Set(['P','BR','DIV','SPAN','B','STRONG','I','EM','U','S','DEL','H1','H2','H3','H4','BLOCKQUOTE','UL','OL','LI','A','IMG','HR','PRE','CODE']);
 const urlOk=(value,image=false)=>{try{const url=new URL(value,location.href);if(image&&url.protocol==='data:')return /^data:image\/(png|jpeg|webp|gif);base64,/i.test(value);return url.protocol==='https:'||url.protocol==='http:'||(!image&&url.protocol==='mailto:')}catch(_){return false}};
 [...doc.body.querySelectorAll('*')].forEach(element=>{if(!allowed.has(element.tagName)){element.replaceWith(...element.childNodes);return;}[...element.attributes].forEach(attribute=>{const name=attribute.name.toLowerCase();if((element.tagName==='A'&&name==='href'&&urlOk(attribute.value))||(element.tagName==='IMG'&&name==='src'&&urlOk(attribute.value,true))||(element.tagName==='IMG'&&['alt','width','height'].includes(name))||(element.tagName==='A'&&name==='title'))return;element.removeAttribute(attribute.name)});if(element.tagName==='A'){element.setAttribute('rel','noopener noreferrer');element.setAttribute('target','_blank')}if(element.tagName==='IMG'){element.setAttribute('loading','lazy');element.setAttribute('alt',element.getAttribute('alt')||'')}});
 return doc.body.innerHTML;
}
export function safeCover(value){const source=String(value||'');if(/^data:image\/(png|jpeg|webp|gif);base64,/i.test(source)&&source.length<8000000)return source;try{const url=new URL(source);if(url.protocol==='https:'||url.protocol==='http:')return url.href}catch(_){}return ''}
export function coverMarkup(value,escapeHtml,className='cover-image'){const source=safeCover(value);return source?'<img class="'+className+'" src="'+escapeHtml(source)+'" alt="" loading="lazy">':''}
function isValidChapter(chapter) {
 return Boolean(
  chapter &&
  typeof chapter === 'object' &&
  typeof chapter.id === 'string' &&
  typeof chapter.title === 'string' &&
  typeof chapter.text === 'string'
 );
}

function isValidEdition(edition) {
 if (!edition || typeof edition !== 'object' || Array.isArray(edition)) return false;
 if (edition.id !== undefined && typeof edition.id !== 'string') return false;
 if (edition.name !== undefined && typeof edition.name !== 'string') return false;

 return edition.chapters === undefined ||
  (Array.isArray(edition.chapters) && edition.chapters.every(isValidChapter));
}

export function validBackupBook(book) {
 if (!book || typeof book !== 'object' || Array.isArray(book)) return false;
 if (typeof book.id !== 'string' || !book.id || typeof book.title !== 'string') return false;
 if (!Array.isArray(book.chapters) || !book.chapters.every(isValidChapter)) return false;

 if (book.bible != null && (
  typeof book.bible !== 'object' ||
  Array.isArray(book.bible)
 )) return false;

 if (book.editions !== undefined && (
  !Array.isArray(book.editions) ||
  !book.editions.every(isValidEdition)
 )) return false;

 if (book.notes !== undefined && (
  !Array.isArray(book.notes) ||
  !book.notes.every(note => note && typeof note === 'object' && !Array.isArray(note))
 )) return false;

 if (book.planner !== undefined && (
  !book.planner ||
  typeof book.planner !== 'object' ||
  Array.isArray(book.planner) ||
  (book.planner.items !== undefined && !Array.isArray(book.planner.items))
 )) return false;

 return true;
}
export function setEditorContent(element,value,escapeHtml){const raw=String(value||'');element.innerHTML=/<(p|div|h[1-6]|ul|ol|blockquote|br)\b/i.test(raw)?safeHtml(raw):plainToHtml(raw,escapeHtml)}

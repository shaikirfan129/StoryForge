/* Book-scoped context lifecycle. Persistent data stays in the library; only the active reference is held here. */
export function createBookContextManager({onUnload=()=>{},onLoad=()=>{}}={}){
 let active=null;
 function enter(book,edition=null,chapter=null){if(active?.bookId!==book?.id)leave();if(!book)return null;active={bookId:book.id,editionId:edition?.id||null,chapterId:chapter?.id||null};onLoad(active);return {...active};}
 function update(edition=null,chapter=null){if(!active)return null;active={...active,editionId:edition?.id||null,chapterId:chapter?.id||null};return {...active};}
 function leave(){if(active){const previous=active;active=null;onUnload(previous)}}
 function current(){return active?{...active}:null}
 return Object.freeze({enter,update,leave,current});
}
export function getBookContext(library,bookId){return library?.books?.find(book=>book.id===bookId)||null}

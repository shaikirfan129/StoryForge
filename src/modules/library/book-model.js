export const STORY_BIBLE_SHEETS = [
  'Story Overview','Lore and History','Characters','World-building','Story Arcs','Timeline',
  'Factions and Relationships','Rules and Systems','Locations and Places',
  'Objects and Important Items','Chapters and Events','Canon and Continuity'
];

const LEGACY_SHEET_MAP = {
  'Identity':'Story Overview',
  'Characters':'Characters',
  'World & Lore':['Lore and History','World-building'],
  'Timeline':'Timeline',
  'Relationships':'Factions and Relationships',
  'Plot Threads':'Story Arcs',
  'Locations':'Locations and Places',
  'Rules & Systems':'Rules and Systems',
  'Voice & Style':'Story Overview',
  'Themes':'Story Overview',
  'Author Decisions':'Canon and Continuity',
  'Open Questions':'Canon and Continuity'
};

export function createId(prefix='item') {
  return prefix+'_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8);
}

export function normalizeGenres(values) {
  const savedGenres = Array.isArray(values) ? values : (values ? [values] : []);
  const uniqueGenres = new Map();

  savedGenres.forEach(value => {
    const genre = String(value || '').trim();
    const key = genre.toLocaleLowerCase();

    if (genre && !uniqueGenres.has(key)) {
      uniqueGenres.set(key, genre);
    }
  });

  return [...uniqueGenres.values()];
}

export function normalizeBook(book) {
  if (!book || typeof book !== 'object') return book;
  if (!book.status) book.status = 'priority-1';
  book.genres = normalizeGenres(
    Array.isArray(book.genres) ? book.genres : book.genre
  );
  if (!['priority-1','priority-2','priority-3','idea-stage','completed'].includes(book.status)) book.status='priority-1';
  if (!book.bible || typeof book.bible !== 'object' || Array.isArray(book.bible)) book.bible={};
  const legacy = book.bible;
  const migrated = {};
  STORY_BIBLE_SHEETS.forEach(name => { migrated[name] = typeof legacy[name] === 'string' ? legacy[name] : ''; });
  Object.entries(LEGACY_SHEET_MAP).forEach(([oldName,newName]) => {
    const value=typeof legacy[oldName]==='string'?legacy[oldName]:'';
    if (!value.trim()) return;
    (Array.isArray(newName)?newName:[newName]).forEach(target => {
      if (migrated[target] === value) return;
      migrated[target] = [migrated[target], value].filter(Boolean).join('\n\n');
    });
  });
  book.bible = migrated;
  if (!Array.isArray(book.notes)) book.notes=[];
  if (!book.planner || typeof book.planner!=='object') book.planner={items:[]};
  if (!Array.isArray(book.planner.items)) book.planner.items=[];
  if (!Array.isArray(book.editions) || !book.editions.length) {
    book.editions=[{id:createId('edition'),name:'Standard Edition',description:book.synopsis||'',chapters:Array.isArray(book.chapters)?book.chapters:[]}];
  }
  if (!Array.isArray(book.editions[0].chapters)) book.editions[0].chapters=Array.isArray(book.chapters)?book.chapters:[];
  book.chapters=book.editions[0].chapters;
  return book;
}

export function normalizeLibrary(data) {
  if (!data || !Array.isArray(data.books)) return {books:[]};
  data.books.forEach(normalizeBook);
  return data;
}

export function addBookDefaults(book) {
  return normalizeBook({
    ...book,
    status:book.status||'priority-1',
    genres:Array.isArray(book.genres)?book.genres:[],
    bible:Object.fromEntries(STORY_BIBLE_SHEETS.map(name=>[name,''])),
    notes:[],
    planner:{items:[]},
    editions:[{id:createId('edition'),name:'Standard Edition',description:book.synopsis||'',chapters:book.chapters||[]}]
  });
}

export function createNote(book, note) {
  const rows=book.notes||(book.notes=[]);
  const number=rows.reduce((max,item)=>Math.max(max,Number(item.number)||0),0)+1;
  const entry={id:createId('note'),number,title:String(note.title||'Untitled idea'),description:String(note.description||''),reference:String(note.reference||''),likedElement:String(note.likedElement||''),application:String(note.application||''),status:note.status||'proposed',createdAt:new Date().toISOString()};
  rows.push(entry);
  return entry;
}

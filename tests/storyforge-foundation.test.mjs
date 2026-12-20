import test from 'node:test';
import assert from 'node:assert/strict';
import {STORY_BIBLE_SHEETS,normalizeBook,addBookDefaults,createNote} from '../src/modules/library/book-model.js';
import {addPlannerItem} from '../src/modules/library/notes-planner.js';
import {createBookContextManager} from '../src/modules/ai/context-manager.js';

test('new books receive the twelve sheets, a standard edition, notes and planner',()=>{
 const book=addBookDefaults({id:'b1',title:'Test',chapters:[{id:'c1',title:'Chapter 1',text:''}]});
 assert.equal(Object.keys(book.bible).length,12);
 assert.deepEqual(Object.keys(book.bible),STORY_BIBLE_SHEETS);
 assert.equal(book.editions[0].name,'Standard Edition');
 assert.equal(book.editions[0].chapters[0].id,'c1');
 assert.deepEqual(book.notes,[]);
 assert.deepEqual(book.planner.items,[]);
});

test('legacy Story Bible notes migrate without dropping their text',()=>{
 const book=normalizeBook({id:'legacy',title:'Legacy',chapters:[],bible:{Identity:'Hero is named Asha',Characters:'Asha is brave', 'World & Lore':'The city is ancient', 'Open Questions':'Who built it?'}});
 assert.match(book.bible['Story Overview'],/Hero is named Asha/);
 assert.match(book.bible.Characters,/Asha is brave/);
 assert.match(book.bible['World-building'],/The city is ancient/);
 assert.match(book.bible['Canon and Continuity'],/Who built it\?/);
 assert.equal(book.editions[0].name,'Standard Edition');
});

test('notes receive sequential numbers and planner entries persist on their book',()=>{
 const book=addBookDefaults({id:'b2',title:'Notes test',chapters:[]});
 assert.equal(createNote(book,{title:'First'}).number,1);
 assert.equal(createNote(book,{title:'Second'}).number,2);
 const task=addPlannerItem(book,{title:'Outline chapter'});
 assert.equal(book.planner.items[0].id,task.id);
 assert.equal(task.status,'planned');
});

test('book context is unloaded on exit and switches cleanly between books',()=>{
 const events=[];
 const manager=createBookContextManager({onLoad:ctx=>events.push(['load',ctx.bookId]),onUnload:ctx=>events.push(['unload',ctx.bookId])});
 manager.enter({id:'one'});
 manager.enter({id:'two'});
 assert.deepEqual(events,[['load','one'],['unload','one'],['load','two']]);
 manager.leave();
 assert.equal(manager.current(),null);
 assert.deepEqual(events.at(-1),['unload','two']);
});

import {createNote,createId} from './book-model.js';
export function addBookNote(book,note){return createNote(book,note)}
export function addPlannerItem(book,item){if(!book.planner||typeof book.planner!=='object')book.planner={items:[]};if(!Array.isArray(book.planner.items))book.planner.items=[];const entry={id:createId('plan'),title:String(item.title||'Untitled task'),description:String(item.description||''),status:'planned',createdAt:new Date().toISOString()};book.planner.items.push(entry);return entry}
export function updatePlannerItem(book,id,patch){const item=book.planner?.items?.find(row=>row.id===id);if(!item)return false;Object.assign(item,patch);return true}

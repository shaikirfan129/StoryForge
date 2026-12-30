import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser=await chromium.launch({headless:true});
const errors=[];
try{
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.addInitScript(()=>localStorage.setItem('storyforge.library.v1',JSON.stringify({books:[{id:'edition-book',title:'Edition Acceptance Novel',author:'Acceptance Author',synopsis:'Book description',genres:['Fantasy'],kind:'standalone',chapters:[{id:'standard-chapter',title:'Original Chapter',text:'Original Standard Edition manuscript remains intact.'}]}]})));
 const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:4173',{waitUntil:'networkidle'});await page.getByRole('button',{name:'Library'}).click();
 await page.locator('#bookGrid [data-open]').click();await page.locator('#module06MainEdition').click();
 assert.equal(await page.locator('[data-module06-edition]').count(),1);
 await page.locator('#module06NewEdition').click();await page.locator('#module06EditionName').fill('Revised Edition');await page.locator('#module06EditionDescription').fill('A separately maintained revision.');await page.locator('#module06EditionForm button[type=submit]').click();
 assert.equal(await page.locator('[data-module06-edition]').count(),2);
 await page.locator('[data-module06-edition]').filter({hasText:'Revised Edition'}).click();
 assert.equal(await page.locator('[data-module06-chapter]').count(),0);
 await page.locator('#module06AddChapter').click();await page.locator('[data-module06-chapter]').click();await page.locator('#writeMode').click();await page.locator('#chapterEditor').fill('Revised edition content is stored separately.');await page.locator('#readMode').click();
 const ids=await page.evaluate(()=>{const b=JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0];return {standard:b.editions[0].id,revised:b.editions[1].id}});
 await page.locator('#module06WorkspaceBack').click();await page.locator('#module06BackEditions').click();await page.locator('[data-module06-edition]').filter({hasText:'Standard Edition'}).click();
 assert.match(await page.locator('#module06ChapterList').innerText(),/Original Chapter/);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0]);
 assert.equal(saved.editions.length,2);assert.match(saved.editions.find(e=>e.id===ids.standard).chapters[0].text,/Original Standard Edition/);assert.match(saved.editions.find(e=>e.id===ids.revised).chapters[0].text,/Revised edition content/);
 await page.locator('#module06DefaultEdition').click();
 assert.equal((await page.evaluate(()=>JSON.parse(localStorage.getItem('storyforge.library.v1')).books[0])).defaultEditionId,ids.standard);
 assert.deepEqual(errors,[]);
 await context.close();
}finally{await browser.close();}

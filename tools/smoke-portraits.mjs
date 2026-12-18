// Explicit completed-campaign fixture for presentation QA; never changes real saves.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { completedStoryFixture } from './menu-smoke-helpers.mjs';
const port=8795, output='artifacts/portraits', errors=[], checks=[];
await mkdir(output,{recursive:true});
let server,browser;
try {
 server=spawn(process.execPath,['tools/dev-server.mjs',`--port=${port}`],{stdio:['ignore','pipe','pipe']});
 let ready='';server.stdout.on('data',s=>ready+=s);server.stderr.on('data',s=>ready+=s);
 for(let i=0;i<200&&!ready.includes('Servidor de desenvolvimento');i++) {if(server.exitCode!==null)throw Error(ready);await new Promise(r=>setTimeout(r,50));}
 assert.ok(ready.includes('Servidor de desenvolvimento'),ready);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const pc=await browser.newContext({viewport:{width:1280,height:720}});await completedStoryFixture(pc);
 const page=await pc.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${port}`);
 await page.waitForFunction(()=>window.__app?.frame>2&&__comicUiStatus().loaded);
 assert.deepEqual(await page.evaluate(()=>({portraits:__comicUiStatus().portraits,icons:__comicUiStatus().icons,errors:__comicUiStatus().errors})),{portraits:17,icons:17,errors:[]});
 const ids=['zanata','chupetinha','pavanassi','fujao','pai-fujao','laranjao','djabo'];
 for(let index=0;index<ids.length;index++) {
  const id=ids[index];
  await page.evaluate(async({id,index})=>{
   const {ALL}=await import('/src/data/characters/index.js');
   const a=__app;Object.assign(a,{hero:0,mode:'versus',screen:'vs',foe:ALL[id],vsT:30,vsReady:true});a.render();
  },{id,index});
  await page.screenshot({path:`${output}/${id}-versus.png`});
  await page.evaluate(async index=>{const{createRunAt,talkLines}=await import('/src/ui/story.js');const run=createRunAt('franco',index,7);run.page=Math.max(0,talkLines(run).findIndex(l=>l.who===run.fights[0].foe));Object.assign(__app,{screen:'storyTalk',mode:'story',story:run});__app.render();},index);
  await page.screenshot({path:`${output}/${id}-dialogue.png`});checks.push(`${id}: versus and story dialogue`);
 }
 // Presentation fixture after transformation, with the same combat identity.
 const form=await page.evaluate(async()=>{
  const{ALL}=await import('/src/data/characters/index.js');const{demon}=await import('/src/data/characters/djabo.js');
  Object.assign(__app,{mode:'training',foe:ALL.djabo});__app.startFight();__app.st.f[1].ch=demon;
  __app.st.winner=1;__app.screen='result';__app.cur=0;__app.render();
  return {id:__app.st.f[1].ch.id,form:__app.st.f[1].ch.form};
 });assert.deepEqual(form,{id:'djabo',form:2});await page.screenshot({path:`${output}/djabo-demon-result.png`});checks.push('Djabo demon result preserves fighter identity');
 const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await completedStoryFixture(mobile);
 const p=await mobile.newPage();p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${port}`);
 await p.waitForFunction(()=>window.__app?.frame>2&&__comicUiStatus().loaded);
 await p.locator('[data-action="versus"]').tap();await p.locator('[data-action="confirm-selection"]').tap();
 await p.waitForFunction(()=>__app.screen==='selectFoe'&&document.querySelectorAll('.mobile-fighter-icon[data-paint$="|icon"]').length===16);
 assert.equal(await p.locator('.mobile-fighter-icon').count(),16);
 for(const index of [8,9,10,11,12,13,14,15]){await p.locator(`[data-action="pick-${index}"]`).tap();await p.screenshot({path:`${output}/mobile-rival-${index}.png`});}
 const overflow=await p.locator('#accessible-menu').evaluate(el=>el.scrollWidth>el.clientWidth+1);assert.equal(overflow,false);
 checks.push('mobile: 16 normalized final icons, all bosses, no horizontal overflow');
 await p.setViewportSize({width:844,height:390});await p.screenshot({path:`${output}/mobile-landscape.png`});
 assert.deepEqual(errors,[]);await writeFile(`${output}/result.json`,JSON.stringify({passed:true,checks,errors,physicalDevice:false},null,2));
 console.log(JSON.stringify({passed:true,checks,errors}));
}finally{await browser?.close();server?.kill();}

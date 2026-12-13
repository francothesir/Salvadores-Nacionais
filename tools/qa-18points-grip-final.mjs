import {chromium} from 'playwright-core';import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';
const base=process.argv[2]||'http://127.0.0.1:8000/',out=resolve('artifacts/18points-grip-final');await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const result={base,method:'Native body atlases allowed; held SF6,10 and13; controlled real-core throws, presentation paused only for capture. Not a human playtest.',errors:[],cases:[]};
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}});page.setDefaultTimeout(60000);page.on('pageerror',e=>result.errors.push(e.message));
 await page.goto(base);await page.waitForFunction(()=>__app?.frame>5&&!document.getElementById('loading'));await page.evaluate(async()=>window.qa={...(await import('/src/core/fighter.js')),...(await import('/src/core/match.js')),...(await import('/src/render/throw-presentation.js')),demon:(await import('/src/data/characters/djabo.js')).demon});
 await page.evaluate(()=>{__app.mode='training';__app.hero=0;__app.foe=__roster.HEROES[1];__app.stageId='belem';__app.enterVs();});await page.waitForFunction(()=>__app.vsReady&&__app.arenaWarm);await page.evaluate(()=>__app.startFight());await page.waitForFunction(()=>__app.st.phase==='fight'&&!__app.fx.big);await page.evaluate(()=>cancelAnimationFrame(__app.raf));
 for(const actor of (process.env.GRIP_KITS||'franco,belga,majis,trunks,ryuchi,mdep,chapuh,dney,zanata,chupetinha,pavanassi,fujao,pai-fujao,laranjao,djabo,djabo-demonio').split(',')){
  await page.evaluate(actor=>{const h=__roster.HEROES.findIndex(c=>c.id===actor);__app.hero=h<0?1:h;__app.foe=actor==='djabo-demonio'?qa.demon:h<0?__roster.BOSSES.find(c=>c.id===actor):__roster.HEROES[h===1?0:1];__app.enterVs();},actor);await page.waitForFunction(()=>{__app.render();return __app.vsReady&&__app.arenaWarm;});await page.evaluate(()=>{__app.startFight();__app.fx.big=null;__app.fx.banner=null;});
 for(const face of [1,-1])for(const back of [false,true]){
  await page.evaluate(({face,back,actor})=>{const a=__app;const ch=actor==='djabo-demonio'?qa.demon:[...__roster.HEROES,...__roster.BOSSES].find(c=>c.id===actor),target=ch.id==='belga'?__roster.HEROES[0]:__roster.HEROES[1];const side=ch.boss?1:0,chars=side?[target,ch]:[ch,target];a.st=qa.createMatch({chars,training:true,seed:1});a.st.phase='fight';a.st.pf=300;a.st.f[side].x=face>0?1200:1400;a.st.f[1-side].x=a.st.f[side].x+face*145;a.st.f[side].face=face;a.st.f[1-side].face=-face;window.gripTest={face,back,tick:0,actor,side};},{face,back,actor});
  for(const sf of [6,10,13]){
   await page.evaluate(sf=>{const a=__app,g=gripTest;for(let n=0;n<60;n++){if(a.st.f[g.side].state==='throwing'&&a.st.f[g.side].sf===sf)break;const input={x:g.back?-g.face:0,T:g.tick++===0?1:0};qa.step(a.st,g.side?{}:input,g.side?input:{});a.frame++;}a.render();},sf);
   await page.waitForFunction(()=>{__app.render();const p=__spritePresentationStatus(__app.st.f[0]),q=__spritePresentationStatus(__app.st.f[1]);return p&&q&&!p.preview&&!q.preview;});
   const row=await page.evaluate(()=>({actor:gripTest.actor,side:gripTest.side,face:gripTest.face,back:gripTest.back,f:__app.st.f.map(f=>({id:f.ch.id,x:f.x,y:f.y,state:f.state,sf:f.sf,presentation:qa.throwPresentation(__app.st).get(f),drawn:__spritePresentationStatus(f)}))}));
   assert.equal(row.f[row.side].state,'throwing');assert.equal(row.f[row.side].sf,sf);if(sf<=10){assert.equal(row.f[1-row.side].presentation.y,0);assert.equal(row.f[1-row.side].presentation.phase,'clinch');}const name=`${actor}-grip-${back?'back':'front'}-${face}-sf${sf}.jpg`;await page.screenshot({path:out+'/'+name,type:'jpeg',quality:88});result.cases.push({...row,image:name});console.log(actor,face,back,sf);
  }
 }
 }
 assert.deepEqual(result.errors,[]);await writeFile(out+'/result.json',JSON.stringify(result,null,2));console.log(JSON.stringify({cases:result.cases.length,errors:result.errors}));
}catch(e){result.failure=e.stack;await writeFile(out+'/result.json',JSON.stringify(result,null,2));throw e;}finally{await browser.close();}

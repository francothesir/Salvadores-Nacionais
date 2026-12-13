import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const base=process.argv[2]||'http://127.0.0.1:8000/';
const out=resolve(process.argv[3]||'artifacts/18points-poses-browser');await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results={base,method:'Chromium headless, native atlas requests intentionally aborted; all required motion previews remain real HTTP image assets. Controlled training setup and real keyboard jumps. Not a human playtest.',errors:[],blocked:[],cases:[],live:[]};
try{
 const context=await browser.newContext({viewport:{width:1280,height:720}});const page=await context.newPage();page.setDefaultTimeout(60000);
 const nativeBodies=new Set();
 await page.route('**/*',async route=>{if(nativeBodies.has(route.request().url())){results.blocked.push(route.request().url());await route.abort('failed');}else await route.continue();});
 page.on('pageerror',error=>results.errors.push(error.message));
 await page.goto(base);await page.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
 assert.equal(await page.evaluate(()=>typeof window.__spritePresentationStatus),'function','main must expose the read-only presentation diagnostic');
 const urls=await page.evaluate(()=>Object.entries(__SPRITES).flatMap(([pack,strips])=>pack.startsWith('fx-')||pack.endsWith('-fx')?[]:Object.entries(strips).filter(([name])=>!/^fx-|^(?:tinta|flash|quadro|adversario|laser|recarga|disparo|impacto|projetil)/.test(name)).map(([,url])=>new URL(url,location.href).href)));
 for(const url of urls)nativeBodies.add(url);
 await page.evaluate(async()=>window.qa={...(await import('/src/core/fighter.js')),...(await import('/src/core/match.js')),...(await import('/src/render/throw-presentation.js'))});
 async function enter(hero,foe){
  await page.evaluate(({hero,foe})=>{cancelAnimationFrame(__app.raf);__app.paused=false;__app.systemPaused=false;__app.sub=null;__app.mode='training';__app.hero=hero;__app.foe=__roster.HEROES[foe];__app.stageId='belem';__app.enterVs();__app.run();},{hero,foe});
  await page.waitForFunction(()=>__app.vsReady&&__app.arenaWarm);await page.evaluate(()=>__app.startFight());await page.waitForFunction(()=>__app.st.phase==='fight'&&!__app.fx.big&&!__app.fx.banner);
 }
 // Real elapsed-time keyboard input, with no native body atlas available.
 await enter(5,0);
 await page.evaluate(()=>{window.live=[];window.liveOn=true;function sample(){const f=__app.st.f[0],s=__spritePresentationStatus(f);if(s&&s.sf===f.sf)live.push({...s,y:f.y,time:performance.now()});if(liveOn)requestAnimationFrame(sample);}requestAnimationFrame(sample);});
 await page.keyboard.press('w',{delay:50});await page.waitForTimeout(300);await page.keyboard.press('w',{delay:50});await page.waitForTimeout(200);await page.screenshot({path:out+'/mdep-double-jump-preview.jpg',type:'jpeg',quality:82});await page.waitForTimeout(900);
 await page.keyboard.press('j',{delay:50});await page.waitForTimeout(500);await page.keyboard.press('k',{delay:50});await page.waitForTimeout(600);
 results.live=await page.evaluate(()=>{liveOn=false;return live;});
 const airborne=results.live.filter(s=>s.state==='air');assert.ok(airborne.length>8);assert.ok(airborne.every(s=>s.action==='pulo'&&s.preview),'cold airborne frames must be the actual jump clip');assert.ok(new Set(airborne.map(s=>s.index)).size>=3,'preview advances actual jump cells');
 // All seven opt-ins, in both fighting orientations, on the actual renderer.
 for(const hero of [5,1]){
  await enter(hero,hero===5?1:0);await page.evaluate(()=>cancelAnimationFrame(__app.raf));
  const keys=hero===5?['6H','4H','4M']:['6H','4H','5LL','5LLL'];
  for(const face of [1,-1])for(const key of keys){
   const row=await page.evaluate(async({key,face})=>{
    const a=__app;a.st=qa.createMatch({chars:[__roster.HEROES[a.hero],a.foe],training:true,seed:1});a.st.phase='fight';a.st.pf=300;
    const f=a.st.f[0],o=a.st.f[1];f.face=face;f.x=face>0?1050:1500;o.x=face>0?1550:1000;
    if(!qa.startMove(a.st,f,key))throw Error('Cannot start '+key);
    const contact=f.move.hits.map(h=>h.from);const samples=[];
    for(let sf=0;sf<f.move.total;sf++){
     f.sf=sf;a.frame++;a.render();const shown=__spritePresentationStatus(f);samples.push({...shown,sf});
     if(contact.includes(sf))await new Promise(r=>setTimeout(r,1));
    }
    f.sf=contact[0];a.render();
    return{id:f.ch.id,key,face,contact,samples};
   },{key,face});
   assert.ok(row.samples.every(s=>s.pack===row.id+'-exclusive-20261212'&&s.action==='golpe-'+key&&s.preview),row.id+' '+key+' must retain its own clip in every frame');
   assert.ok(new Set(row.samples.map(s=>s.index)).size===6,'all six native drawings reachable');results.cases.push(row);
   await page.screenshot({path:out+`/${row.id}-${key}-${face}.jpg`,type:'jpeg',quality:80});
  }
 }
 // Verify held-pose selection and paired visual endpoints through real core steps.
 await enter(0,1);await page.evaluate(()=>cancelAnimationFrame(__app.raf));
 results.throw=await page.evaluate(()=>{
  const a=__app;a.st=qa.createMatch({chars:[__roster.HEROES[0],__roster.HEROES[1]],training:true,seed:1});a.st.phase='fight';a.st.pf=300;a.st.f[0].x=1200;a.st.f[1].x=1345;const rows=[];
  for(let tick=0;tick<40;tick++){qa.step(a.st,{x:-1,T:tick===0?1:0},{});a.frame++;a.render();const f=a.st.f[1],p=qa.throwPresentation(a.st).get(f);rows.push({tick,state:f.state,sf:f.sf,x:f.x,y:f.y,presentation:p,status:__spritePresentationStatus(f)});}return rows;
 });
 const held=results.throw.filter(r=>r.state==='thrown');assert.ok(held.length>4);assert.ok(held.every(r=>r.status.action===r.presentation.sprite.name&&r.status.preview));const last=held.at(-1),released=results.throw.find(r=>r.tick===last.tick+1);assert.ok(Math.abs(last.presentation.x-(released.presentation?.x??released.x))<1,'release cannot snap 195px');
 assert.deepEqual(results.errors,[]);await writeFile(out+'/result.json',JSON.stringify(results,null,2));console.log(JSON.stringify({cases:results.cases.length,liveFrames:results.live.length,blockedRequests:results.blocked.length,errors:results.errors}));
}catch(error){results.failure=error.stack;await writeFile(out+'/result.json',JSON.stringify(results,null,2));throw error;}finally{await browser.close();}

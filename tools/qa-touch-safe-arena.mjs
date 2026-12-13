import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {build} from 'esbuild';
// Run after npm run build. An explicit --base may also target the compact site.
// Core fixtures are bundled from this checkout, so deployed sites need no /src route.
const option=name=>process.argv.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3);
const out=option('output')||process.env.TOUCH_SAFE_ARENA_OUTPUT||'artifacts/qa-touch-safe-arena';
const port=Number(option('port')||process.env.SMOKE_PORT||8892);
const remoteBase=option('base')||process.env.TOUCH_SAFE_ARENA_BASE_URL;
const base=remoteBase||`http://127.0.0.1:${port}/`;
await mkdir(out,{recursive:true});
const fixture=await build({stdin:{resolveDir:process.cwd(),contents:`
 import * as match from './src/core/match.js';
 import * as fighter from './src/core/fighter.js';
 import * as lessons from './src/ui/lessons.js';
 import * as throws from './src/render/throw-presentation.js';
 import * as camera from './src/render/fight-camera.js';
 window.qa={...match,...fighter,...lessons,...throws,...camera};
`},bundle:true,write:false,platform:'browser',format:'iife',logLevel:'silent'});
const result={base,method:'Chrome touch emulation; real integrated fit/render pipeline, CDP touches and deterministic game ticks. Body framing uses presentation bounds plus visual screenshots. No physical-phone or comfort certification.',errors:[],httpErrors:[],cases:[],input:[]};
let browser,server;
try {
 if(!remoteBase) {
  server=spawn(process.execPath,['tools/dev-server.mjs',`--port=${port}`],{stdio:['ignore','pipe','pipe']});
  let log='';server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
  for(let i=0;i<200&&!log.includes('Servidor de desenvolvimento');i++){if(server.exitCode!==null)throw Error(log);await new Promise(resolve=>setTimeout(resolve,50));}
  assert.ok(log.includes('Servidor de desenvolvimento'),'Native server did not start: '+log);
 }
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'/usr/bin/chromium'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 result.browserVersion=browser.version();
 const context=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const page=await context.newPage();page.setDefaultTimeout(90000);
 page.on('pageerror',e=>result.errors.push(e.message));page.on('response',r=>{if(r.status()>=400)result.httpErrors.push({status:r.status(),url:r.url()});});
 const target=new URL(base);target.searchParams.set('touch','1');target.searchParams.set('audioLab','mdep');
 await page.goto(target.href);
 await page.waitForFunction(()=>window.__app?.frame>5&&!document.querySelector('#loading'));
 await page.touchscreen.tap(422,180);
 await page.waitForFunction(()=>__app.screen==='fight'&&__app.st.phase==='fight'&&!__app.fx.big);
 await page.evaluate(()=>cancelAnimationFrame(__app.raf));
 await page.addScriptTag({content:fixture.outputFiles[0].text});
 const cdp=await context.newCDPSession(page);
 async function begin(hero,foe='belga') {
  await page.evaluate(({hero,foe})=>{const a=__app;a.mode='training';a.hero=__roster.HEROES.findIndex(h=>h.id===hero);a.foe=[...__roster.HEROES,...__roster.BOSSES].find(h=>h.id===foe);a.stageId='belem';a.enterVs();},{hero,foe});
  await page.waitForFunction(()=>{__app.render();return __app.vsReady&&__app.arenaWarm;});
  await page.evaluate(()=>{__app.startFight();const a=__app;a.st.phase='fight';a.st.pf=300;a.fx.big=null;a.fx.banner=null;a.renderScale=.6;a.render();});
 }
 const overlap=(a,b)=>a.x<b.x+b.width-.1&&a.x+a.width>b.x+.1&&a.y<b.y+b.height-.1&&a.y+a.height>b.y+.1;
 async function proof(label,shot=true) {
  await page.waitForFunction(()=>{__app.render();return __app.st.f.every(f=>{const p=__spritePresentationStatus(f);return p&&!p.preview;});});
  const row=await page.evaluate(()=>{
   const a=__app,c=document.querySelector('#game'),v=a.camera,poses=qa.throwPresentation(a.st);
   const rect=n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};};
   const visible=n=>!n.hidden&&getComputedStyle(n).display!=='none'&&n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0;
   return {size:{width:innerWidth,height:innerHeight},landscape:a.touchLandscape,portrait:a.mobilePortrait,preferences:{leftHanded:a.preferences.leftHanded,largeButtons:a.preferences.largeButtons},backing:[c.width,c.height],renderScale:a.renderScale,arena:rect(c),camera:v,layout:a.touchLandscapeLayout,
    hud:{visible:visible(document.querySelector('#mobile-hud')),rect:rect(document.querySelector('#mobile-hud')),names:[...document.querySelectorAll('.fighter-meter strong')].map(n=>({text:n.textContent,rect:rect(n)}))},
    fighters:a.st.f.map(f=>{const p=poses.get(f),view=p?{...f,x:p.x,y:p.y}:f,b=qa.fighterCameraBounds(view);return{id:f.ch.id,state:f.state,sf:f.sf,x:f.x,y:f.y,airJumps:f.airJumps,pose:p,drawn:__spritePresentationStatus(f),bounds:{left:(b.left-v.x)*v.zoom,right:(b.right-v.x)*v.zoom,top:b.top*v.zoom+v.offsetY,bottom:b.bottom*v.zoom+v.offsetY}};}),
    targets:[...document.querySelectorAll('#dpad,#btns .tb,#tpause,#training-tools summary,#training-tools[open] button,#question,#lesson-panel button')].filter(visible).map(n=>({id:n.id||n.dataset.k||n.textContent,...rect(n)}))};
  });
  assert.equal(row.landscape,true);assert.equal(row.portrait,false);assert.equal(row.hud.visible,true);
  const scale=row.backing[1]/1080;assert.ok(Math.abs(row.backing[0]/row.camera.viewportWidth-scale)<1e-6,'uniform backing scale');
  assert.ok(Math.abs(row.arena.width/row.arena.height-row.backing[0]/row.backing[1])<.01,'uniform CSS scale');
  for(const f of row.fighters){assert.equal(f.drawn.preview,false);assert.ok(f.bounds.top>=row.camera.safeTop-.1,f.id+' head');assert.ok(f.bounds.left>=-.1&&f.bounds.right<=row.camera.viewportWidth+.1,f.id+' horizontal');}
  for(const r of row.targets){assert.ok(r.width>=43.9&&r.height>=43.9,r.id+'44px');assert.ok(r.x>=-.1&&r.y>=-.1&&r.x+r.width<=row.size.width+.1&&r.y+r.height<=row.size.height+.1,r.id+' viewport');assert.ok(!overlap(r,row.arena),r.id+' arena');assert.ok(!overlap(r,row.hud.rect),r.id+' HUD');}
  for(let i=0;i<row.targets.length;i++)for(let j=i+1;j<row.targets.length;j++)assert.ok(!overlap(row.targets[i],row.targets[j]),row.targets[i].id+' / '+row.targets[j].id);
  assert.equal(row.targets.filter(t=>['G','S','X','L','M','H','T'].includes(t.id)).length,7);
  if(shot){row.image=label+'.jpg';await page.screenshot({path:out+'/'+row.image,type:'jpeg',quality:88});}
  result.cases.push({label,...row});
 }
 async function touchAt(x,y,heldTicks=1){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});await page.evaluate(n=>{for(let i=0;i<n;i++){__app.tick();__app.render();}},heldTicks);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.evaluate(()=>{__app.tick();__app.render();});}
 for(const [w,h]of[[844,390],[667,375]]) {
  await page.setViewportSize({width:w,height:h});await begin('mdep');
  await page.evaluate(()=>{const a=__app;a.preferences.leftHanded=false;a.preferences.largeButtons=false;const[p,q]=a.st.f;p.x=110;q.x=400;p.face=1;q.face=-1;a.render();});
  const pad=await page.locator('#dpad').boundingBox(),x=pad.x+pad.width*.5,y=pad.y+pad.height*.13;
  await touchAt(x,y,9);await page.evaluate(()=>{for(let i=0;i<12;i++){__app.tick();__app.render();}});await touchAt(x,y);
  const jump=await page.evaluate(()=>{const a=__app;for(let i=0;i<80;i++){if(a.st.f[0].state==='air'&&a.st.f[0].airJumps===0&&a.st.f[0].vy<=0)break;a.tick();a.render();}return{y:a.st.f[0].y,airJumps:a.st.f[0].airJumps};});
  assert.ok(jump.y>550);assert.equal(jump.airJumps,0);result.input.push({w,h,doubleJump:jump});await proof(`${w}-mdep-double-jump`);
  for(const face of[1,-1]) {
   await begin('franco');await page.evaluate(face=>{const a=__app,[p,q]=a.st.f;p.x=face===1?110:2490;q.x=p.x+face*145;p.face=face;q.face=-face;for(let i=0;i<20;i++){qa.step(a.st,{x:-face,T:i===0?1:0},{});a.frame++;a.render();if(p.state==='throwing'&&p.sf===6)break;}},face);
   await proof(`${w}-franco-back-grip-${face}`);
   await page.evaluate(()=>{const a=__app;for(let i=0;i<20&&a.st.f[0].sf<13;i++){qa.step(a.st,{},{});a.frame++;a.render();}});await proof(`${w}-franco-back-release-${face}`,false);
  }
  await begin('belga','franco');await page.evaluate(()=>{const a=__app;a.preferences.leftHanded=true;a.preferences.largeButtons=true;const[p,q]=a.st.f;p.x=2490;q.x=2315;p.face=-1;q.face=1;a.render();});
  await page.locator('#training-tools summary').tap();await page.evaluate(()=>__app.render());await proof(`${w}-left-large-training`);
  await page.locator('#training-tools summary').tap();
  for(let press=0;press<3;press++) {const b=await page.locator('#btns [data-k="L"]').boundingBox();await touchAt(b.x+b.width/2,b.y+b.height/2);await page.evaluate(()=>{for(let i=0;i<8;i++){__app.tick();__app.render();}});}
  await proof(`${w}-left-large-belga-attacks`);
  assert.equal(result.cases.at(-1).fighters[0].drawn.action,'golpe-5LL','touch chain must reach the real second native attack');
  assert.ok(await page.evaluate(()=>__app.hud.combo[0].n>=2),'touch chain must cause at least2 actual hits');
  await page.evaluate(()=>{__app.mode='tutorial';__app.lesson=qa.createLesson(__app.st.f[0].x);__app.render();});await proof(`${w}-left-large-tutorial`);
  const skip=await page.locator('#lesson-panel [data-k="skip"]').boundingBox();await touchAt(skip.x+skip.width/2,skip.y+skip.height/2);assert.equal(await page.evaluate(()=>__app.lesson.index),1);await page.evaluate(()=>{__app.mode='training';__app.lesson=null;__app.render();});
  result.input.push(await page.evaluate(()=>({w:innerWidth,belgaState:__app.st.f[0].state,belgaMove:__app.st.f[0].move?.id||__app.st.f[0].move?.key,pressedL:__app.devices?.touch?.L})));
  // Native pause/resume and a portrait rotation must retain the same match.
  const before=await page.evaluate(()=>({frame:__app.st.frame,round:__app.st.round,hp:__app.st.f.map(f=>f.hp)}));
  await page.locator('#tpause').tap();await page.evaluate(()=>__app.tick());assert.equal(await page.evaluate(()=>__app.paused),true);
  await page.evaluate(()=>{__app.paused=false;__app.render();});await page.setViewportSize({width:h,height:w});await page.evaluate(()=>__app.render());
  const portrait=await page.evaluate(()=>({portrait:__app.mobilePortrait,split:!!__app.touchLandscapeLayout,round:__app.st.round,hp:__app.st.f.map(f=>f.hp)}));assert.equal(portrait.portrait,true);assert.equal(portrait.split,false);assert.equal(portrait.round,before.round);assert.deepEqual(portrait.hp,before.hp);
  result.input.push({w,rotation:portrait});
 }
 await page.setViewportSize({width:667,height:375});await begin('franco','pavanassi');
 await page.evaluate(()=>{const a=__app,[p,q]=a.st.f;p.x=1100;q.x=1550;p.face=1;q.face=-1;qa.startMove(a.st,q,'2S');for(let i=0;i<23;i++){qa.step(a.st,{},{});a.frame++;a.render();}});
 assert.equal(await page.locator('#question').isVisible(),true);await proof('667-questionar-native-cabin');
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.httpErrors,[]);result.passed=true;
 await writeFile(out+'/result.json',JSON.stringify(result,null,2));console.log(JSON.stringify({passed:true,cases:result.cases.length,errors:result.errors,httpErrors:result.httpErrors}));
} catch(e){result.failure=e.stack;await writeFile(out+'/result.json',JSON.stringify(result,null,2));throw e;}finally{try{await browser?.close();}finally{server?.kill('SIGTERM');}}

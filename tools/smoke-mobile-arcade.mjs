import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
const output=process.env.MOBILE_ARCADE_ARTIFACT_DIR||'artifacts/mobile-arcade', checks=[],errors=[];
const base=process.env.MOBILE_ARCADE_BASE_URL||'http://127.0.0.1:8793';
await mkdir(output,{recursive:true});
const server=process.env.MOBILE_ARCADE_BASE_URL?null:spawn(process.execPath,['tools/dev-server.mjs','--port=8793'],{stdio:['ignore','pipe','pipe']});
let ready='';server?.stdout.on('data',s=>ready+=s);server?.stderr.on('data',s=>ready+=s);
let browser;
try {
 if(server){for(let i=0;i<100&&!ready.includes('Servidor de desenvolvimento');i++)await new Promise(r=>setTimeout(r,50));
 assert.ok(ready.includes('Servidor de desenvolvimento'),ready);}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const p=await context.newPage();p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));
 // Rendering/input fixture: keep UI artwork; bypass expensive combat art for repeatable touch checks.
 const fullArt=process.env.MOBILE_ARCADE_FULL_ART==='1';
 await p.goto(base+'/'+(fullArt?'?touch=1':'?sprites=off&stage=off'));
 await p.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
 await p.evaluate(fullArt=>{
  __app.mode='training';__app.foe=__roster.HEROES[1];
  if(fullArt){__app.enterVs();__app.vsT=-1000000;}else __app.startFight();
 },fullArt);
 if(fullArt){
  // Full art is requested by the chosen encounter, never speculatively by title.
  await p.waitForFunction(()=>__app.vsReady&&__app.arenaWarm&&__stageStatus().ready);
  if(await p.evaluate(()=>__app.arenaUseArt===false)){
   await p.evaluate(()=>{__app.enterVs();__app.vsT=-1000000;});
   await p.waitForFunction(()=>__app.vsReady&&__app.arenaWarm&&__app.arenaUseArt);
  }
  await p.evaluate(()=>__app.startFight());
 }
 await p.waitForFunction(()=>__app.screen==='fight'&&!__app.paused&&__app.st.phase==='fight');
 if(fullArt)await p.waitForFunction(()=>__spriteLoadStatus('franco').parado==='decoded'&&__spriteLoadStatus('belga').parado==='decoded'&&__stageStatus().ready);
 const matchFrame=await p.evaluate(()=>__app.st.frame);await p.waitForFunction(frame=>__app.st.frame>frame,matchFrame,{timeout:2000,polling:'raf'});assert.ok(await p.evaluate(()=>__app.st.frame)>matchFrame);
 checks.push('portrait starts and advances combat without orientation pause');
 for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[844,390]]) {
  await p.setViewportSize({width,height});await p.waitForTimeout(120);
  assert.equal(await p.evaluate(()=>__app.paused||__app.systemPaused),false);
  const rects=await p.locator('#dpad,#btns .tb,#tpause,#training-tools summary').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return{id:n.id||n.textContent,x:r.x,y:r.y,w:r.width,h:r.height};}));
  for(const r of rects)assert.ok(r.x>=-1&&r.y>=-1&&r.x+r.w<=width+1&&r.y+r.h<=height+1&&r.w>=44&&r.h>=44,JSON.stringify({width,height,r}));
  for(let a=0;a<rects.length;a++)for(let b=a+1;b<rects.length;b++) {const x=rects[a],y=rects[b];assert.ok(x.x+x.w<=y.x+1||y.x+y.w<=x.x+1||x.y+x.h<=y.y+1||y.y+y.h<=x.y+1,JSON.stringify({width,height,overlap:[x,y]}));}
  const arena=await p.locator('#game').boundingBox();
  if(height>width) {assert.ok(await p.locator('#mobile-hud').isVisible());assert.ok(rects.every(r=>r.y>=arena.y+arena.height),'controls stay below arena');
   assert.ok(await p.locator('#arcade-deck').isVisible(),'portrait uses a separate controller deck');
   const deck=await p.locator('#arcade-deck').boundingBox();assert.ok(deck.y>=arena.y+arena.height-1&&deck.y+deck.height<=height+1,'controller deck stays below game display');
  }
  await p.screenshot({path:`${output}/${width}x${height}.png`});
 }
 checks.push('six viewport sizes: all targets >=44px, within screen, mutually separated; portrait arena unobstructed');
 await p.setViewportSize({width:390,height:844});
 await p.evaluate(()=>{__app.preferences.leftHanded=true;__app.preferences.largeButtons=true;});await p.waitForTimeout(120);
 assert.ok((await p.locator('#dpad').boundingBox()).x>195);await p.screenshot({path:`${output}/left-handed-large.png`});
 await p.evaluate(()=>{__app.preferences.leftHanded=false;__app.preferences.largeButtons=false;});await p.waitForTimeout(100);
 const cdp=await context.newCDPSession(p),pad=await p.locator('#dpad').boundingBox(),button=await p.locator('[data-k="L"]').boundingBox();
 const finger={id:1,x:pad.x+pad.width*.85,y:pad.y+pad.height*.5},attack={id:2,x:button.x+button.width/2,y:button.y+button.height/2};
 const before=await p.evaluate(()=>__app.st.f[0].x);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]});await p.waitForFunction(x=>__app.st.f[0].x>x,before,{timeout:2000,polling:'raf'});
 assert.ok(await p.evaluate(()=>__app.st.f[0].x)>before,'direction moves player');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger,attack]});
 // Capture the transient attack and both held controls atomically. Multiple
 // protocol round trips can outlast a light attack on a busy CI runner.
 const attackProof=await(await p.waitForFunction(()=>{
  const f=__app.st.f[0],buttonDown=document.querySelector('[data-k="L"]').classList.contains('on'),padHeld=!!document.querySelector('#knob').style.transform;
  return f.move&&buttonDown&&padHeld?{frame:__app.st.frame,moveKey:f.moveKey,buttonDown,padHeld}:null;
 },null,{timeout:2000,polling:'raf'})).jsonValue();
 assert.ok(attackProof.moveKey,'attack works while moving');assert.equal(attackProof.buttonDown,true);assert.equal(attackProof.padHeld,true);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await p.locator('.tb.on').count(),0);
 checks.push('real CDP simultaneous movement + attack; release clears held buttons');
 const canvas=await p.locator('#game').boundingBox();
 for(let i=0;i<4;i++)await p.touchscreen.tap(canvas.x+canvas.width/2,canvas.y+canvas.height/2);
 const y=canvas.y+canvas.height/2;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:160,y},{id:2,x:220,y}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:80,y},{id:2,x:300,y}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await p.waitForTimeout(350);assert.equal(await p.evaluate(()=>visualViewport.scale),1);assert.equal(await p.evaluate(()=>scrollY),0);
 checks.push('rapid taps and pinch keep viewport scale=1 and page position=0');
 await p.locator('#training-tools summary').tap();assert.ok(await p.locator('[data-k="dummy"]').isVisible());
 await p.locator('[data-k="dummy"]').tap();await p.waitForFunction(()=>__app.dummy===1);
 await p.locator('#training-tools summary').tap();
 await p.locator('#tpause').tap();await p.waitForFunction(()=>__app.paused);
 const frozen=await p.evaluate(()=>__app.st.frame);await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>__app.st.frame),frozen);
 await p.locator('[data-action="pause-0"]').tap();await p.waitForFunction(()=>!__app.paused);
 checks.push('compact training tools, pause freezes simulation, portrait resume');
 await p.evaluate(()=>{__app.st.f[0].super=1000;});await p.waitForFunction(()=>document.querySelector('.tb-x').classList.contains('ready'),null,{timeout:2000,polling:'raf'});assert.equal(await p.locator('.tb-x').evaluate(el=>el.classList.contains('ready')),true);
 assert.deepEqual(errors,[]);
 await writeFile(`${output}/result.json`,JSON.stringify({passed:true,scope:fullArt?'Chrome touch emulation with full combat art; physical iOS/Android not certified':'Chrome touch emulation; combat art disabled; physical iOS/Android not certified',checks,attackProof,errors},null,2));
 console.log(JSON.stringify({passed:true,checks}));
}finally{await browser?.close();server?.kill('SIGTERM');}

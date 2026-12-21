// Regression scenarios in a real browser; touch/CPU emulation is not a phone certification.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
const arg=(n,d)=>process.argv.find(a=>a.startsWith(`--${n}=`))?.slice(n.length+3)||d;
const out=arg('output','artifacts/mobile-stability');fs.mkdirSync(out,{recursive:true});
let base=arg('base',''),server,browser;
const result={method:'isolated Chrome profiles, CDP touch, diagnostic training and network delay',results:[],errors:[]};
const save=()=>fs.writeFileSync(`${out}/result.json`,JSON.stringify(result,null,2));
const push=result.results.push.bind(result.results);
result.results.push=(...items)=>{const n=push(...items);for(const item of items)console.log('PASS checkpoint',item.id,item.activation||'');save();return n;};
try{
 if(!base){
  const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
  let ready=false;server=spawn(process.execPath,['tools/dev-server.mjs',`--port=${port}`],{stdio:['ignore','pipe','pipe']});
  server.stdout.on('data',b=>{if(b.toString().includes('Servidor'))ready=true;});server.stderr.on('data',b=>process.stderr.write(b));
  for(let i=0;i<100&&!ready;i++)await new Promise(r=>setTimeout(r,50));assert.ok(ready,'server starts');base=`http://127.0.0.1:${port}`;
 }
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});result.browser=browser.version();result.base=base;
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const page=await context.newPage(),cdp=await context.newCDPSession(page);page.setDefaultTimeout(120000);page.on('pageerror',e=>result.errors.push(e.message));
 const requests=[];await cdp.send('Network.enable');cdp.on('Network.requestWillBeSent',e=>requests.push(e.request.url));
 const open=async p=>{await p.goto(base,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.__startupStatus?.phase==='ready'&&__app.frame>5,null,{timeout:120000});};
 const urls=()=>page.evaluate(()=>Object.values(__STAGEPACKS.belem.assets).filter(a=>a.kind!=='audio').map(a=>new URL(a.url,document.baseURI).href));
 const settle=async(n=3)=>{const frame=await page.evaluate(()=>__app.frame);await page.waitForFunction(([f,n])=>__app.frame>=f+n,[frame,n]);};
 const fresh=()=>page.evaluate(()=>{const a=__app;a.paused=false;a.systemPaused=false;a.dummy=0;a.autoplay=false;a.startFight();a.st.phase='fight';a.lastIn=null;window.__mobileAttackSeen=false;if(!window.__mobileRecordStep){window.__mobileRecordStep=a.playtest.recordStep;a.playtest.recordStep=function(st,...args){if(st.f[0].state==='attack')window.__mobileAttackSeen=true;return window.__mobileRecordStep.call(this,st,...args);};}});
 const state=()=>page.evaluate(()=>({frame:__app.st.frame,x:__app.st.f[0].x,input:__app.lastIn,state:__app.st.f[0].state,paused:__app.paused,on:document.querySelectorAll('.tb.on').length,knob:document.querySelector('#knob').style.transform}));
 const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 await open(page);const stageUrls=new Set(await urls());await page.waitForTimeout(8000);
 assert.equal(requests.filter(u=>stageUrls.has(u)).length,0,'title does not request full Belém art');
 assert.equal(await page.evaluate(()=>__stageStatus().loaded),0);
 result.results.push({id:'MOB-03-title',belemRequests:0,idleMs:8000});
 // Exercise the public menus into the selected arena.
 for(const action of ['training','pick-0','confirm-selection','pick-1','confirm-selection','stage-belem','confirm-stage'])await page.locator(`[data-action="${action}"]`).click();
 await page.waitForFunction(()=>__app.screen==='fight');await page.waitForFunction(()=>__stageStatus().ready);
 assert.ok(requests.some(u=>stageUrls.has(u)),'selected arena starts loading');
 result.results.push({id:'MOB-03-selected',stage:await page.evaluate(()=>__stageStatus())});
 await fresh();await settle();
 let pad=await page.locator('#dpad').boundingBox(),button=await page.locator('[data-k="G"]').boundingBox();
 let finger={id:11,x:pad.x+pad.width*.85,y:pad.y+pad.height*.5},guard={id:12,x:button.x+button.width/2,y:button.y+button.height/2};
 await touch('touchStart',[finger]);await touch('touchStart',[finger,guard]);
 await page.waitForFunction(()=>__app.lastIn?.x===1&&__app.lastIn.G===1);const before=await state();
 await page.setViewportSize({width:390,height:800});await settle(12);
 finger.x+=2;await touch('touchMove',[finger,guard]);await settle(8);const resized=await state();
 assert.equal(resized.input.x,1);assert.equal(resized.input.y,0);assert.equal(resized.input.G,1);assert.equal(resized.paused,false);
 const rebasedPad=await page.locator('#dpad').boundingBox();
 finger.x-=.7*rebasedPad.width/2;finger.y-=rebasedPad.height*.4;
 await touch('touchMove',[finger,guard]);
 await page.waitForFunction(()=>__app.lastIn?.x===0&&__app.lastIn.y===1&&__app.lastIn.G===1);
 const movedAfterResize=await state();
 await touch('touchCancel',[]);await settle(8);const cancelled=await state();
 assert.equal(cancelled.input.x,0);assert.equal(cancelled.input.y,0);assert.equal(cancelled.input.G,0);assert.equal(cancelled.on,0);assert.equal(cancelled.knob,'');
 result.results.push({id:'MOB-01-resize-cancel',before,resized,movedAfterResize,cancelled});
 await fresh();await settle();pad=await page.locator('#dpad').boundingBox();
 // Chromium 141 CDP reports screenX/Y=0 for emulated touch. The preceding
 // unmodified CDP scenario covers the client-coordinate fallback. Supply a
 // documented screen-coordinate fixture only for this physical-delta contract.
 await page.locator('#dpad').evaluate(el=>{
  window.__screenCoordinatesFixture=false;window.__originalScreenCoordinates=[];
  const provide=e=>{
   window.__originalScreenCoordinates.push({type:e.type,client:[e.clientX,e.clientY],screen:[e.screenX,e.screenY]});
   if(e.type==='pointerdown')window.__screenCoordinatesFixture=e.screenX===0&&e.screenY===0;
   if(window.__screenCoordinatesFixture)Object.defineProperties(e,{screenX:{value:e.clientX},screenY:{value:e.clientY}});
  };
  el.addEventListener('pointerdown',provide,true);el.addEventListener('pointermove',provide,true);
  window.__removeScreenFixture=()=>{el.removeEventListener('pointerdown',provide,true);el.removeEventListener('pointermove',provide,true);};
 });
 finger={id:15,x:pad.x+pad.width*.85,y:pad.y+pad.height*.5};
 await touch('touchStart',[finger]);await page.waitForFunction(()=>__app.lastIn?.x===1&&__app.lastIn.y===0);
 await page.setViewportSize({width:390,height:790});await settle(8);
 finger.x=pad.x+pad.width*.5;finger.y=pad.y+pad.height*.1;
 await touch('touchMove',[finger]);
 await page.waitForFunction(()=>__app.lastIn?.x===0&&__app.lastIn.y===1,null,{timeout:2000,polling:'raf'});
 const firstDrag=await state(),{screenCoordinatesFixture,originalCoordinates}=await page.evaluate(()=>({screenCoordinatesFixture:__screenCoordinatesFixture,originalCoordinates:__originalScreenCoordinates}));await touch('touchCancel',[]);await page.evaluate(()=>__removeScreenFixture());await settle(4);
 result.results.push({id:'MOB-01-first-drag-after-resize',firstDrag,screenCoordinatesFixture,originalCoordinates});
 await page.setViewportSize({width:390,height:844});await settle();
 pad=await page.locator('#dpad').boundingBox();finger={id:13,x:pad.x+pad.width*.85,y:pad.y+pad.height*.5};
 await touch('touchStart',[finger]);await page.waitForFunction(()=>__app.lastIn?.x===1);
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await settle();assert.equal((await state()).paused,true);
 await touch('touchEnd',[]);await fresh();await settle(8);assert.equal((await state()).input.x,0);
 result.results.push({id:'MOB-01-blur',paused:true,staleDirection:false});
 await fresh();await settle();
 await page.locator('#dpad').evaluate(el=>el.addEventListener('pointerdown',e=>window.__rotationPoint={id:e.pointerId,clientX:e.clientX,clientY:e.clientY,screenX:e.screenX,screenY:e.screenY},{once:true}));
 pad=await page.locator('#dpad').boundingBox();finger={id:16,x:pad.x+pad.width*.85,y:pad.y+pad.height*.5};
 await touch('touchStart',[finger]);await page.waitForFunction(()=>__app.lastIn?.x===1&&__app.lastIn.y===0);
 await page.evaluate(()=>{
  const orientation=screen.orientation;window.__savedAngle=Object.getOwnPropertyDescriptor(orientation,'angle');
  Object.defineProperty(orientation,'angle',{configurable:true,value:180});orientation.dispatchEvent(new Event('change'));
  const p=__rotationPoint;document.querySelector('#dpad').dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:p.id,clientX:p.clientX+200,clientY:p.clientY-280,screenX:p.screenX+200,screenY:p.screenY-280}));
 });
 await settle(8);const rotation=await state();assert.equal(rotation.input.x,1);assert.equal(rotation.input.y,0);assert.equal(rotation.paused,false);
 await touch('touchCancel',[]);await page.evaluate(()=>{if(__savedAngle)Object.defineProperty(screen.orientation,'angle',__savedAngle);else delete screen.orientation.angle;screen.orientation.dispatchEvent(new Event('change'));});
 result.results.push({id:'MOB-01-rotation-fixture',rotation});
 // Count actual input edges, including compatibility clicks from a pointer tap.
 for(const kind of ['click','click-detail1','Enter','Space','pointer']){
  await fresh();await settle(8);const light=page.locator('[data-k="L"]');
  if(kind==='click')await light.evaluate(el=>el.click());
  else if(kind==='click-detail1')await light.evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1})));
  else if(kind==='pointer'){
   await light.evaluate(el=>{
    el.addEventListener('pointerdown',e=>window.__lightPointer=e.pointerId,{once:true});
    // Replace a possible native compatibility click with exactly one explicit
    // click carrying the observed pointer ID, so this branch is exercised.
    el.addEventListener('click',e=>{if(e.isTrusted){e.stopImmediatePropagation();e.preventDefault();}},{capture:true,once:true});
   });
   await light.tap();
   await light.evaluate(el=>el.dispatchEvent(new PointerEvent('click',{bubbles:true,cancelable:true,pointerId:window.__lightPointer,pointerType:'touch',detail:1})));
  }
  else{await light.focus();await page.keyboard.press(kind);}
  // Latch simulation steps: protocol latency must not miss a short attack.
  await page.waitForFunction(()=>window.__mobileAttackSeen,null,{timeout:5000});await settle(15);
  const inputs=await page.evaluate(()=>__app.inputLog.filter(e=>e.b.split(' ').includes('J')));
  assert.equal(inputs.length,1,`${kind}: exactly one light-attack edge`);
  assert.equal(await page.evaluate(()=>__app.lastIn.L),0,`${kind}: released`);
  assert.equal(await page.evaluate(()=>__app.lastIn.y),0,`${kind}: Space does not jump`);
  result.results.push({id:'MOB-04',activation:kind,edges:inputs.length,injectedCompatibilityClick:kind==='pointer'});
 }
 // Repeated keyboard keydown does not produce repeat actions; hidden clears a held finger.
 await fresh();await settle();await page.locator('[data-k="L"]').focus();await page.keyboard.down('Enter');await page.keyboard.down('Enter');await page.keyboard.up('Enter');await settle(15);
 assert.equal(await page.evaluate(()=>__app.inputLog.filter(e=>e.b.split(' ').includes('J')).length),1);
 result.results.push({id:'MOB-04-key-repeat',edges:1});
 await fresh();await settle();pad=await page.locator('#dpad').boundingBox();finger={id:14,x:pad.x+pad.width*.85,y:pad.y+pad.height*.5};
 await touch('touchStart',[finger]);await page.waitForFunction(()=>__app.lastIn?.x===1);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
 assert.equal(await page.evaluate(()=>__app.paused&&__app.systemPaused),true);
 assert.equal(await page.locator('#knob').evaluate(el=>el.style.transform),'');
 await touch('touchEnd',[]);await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
 await fresh();await settle(8);assert.equal((await state()).input.x,0);
 result.results.push({id:'MOB-01-hidden-fixture',paused:true,staleDirection:false});
 const layouts=[];
 for(const [width,height] of [[280,568],[320,568],[360,640],[390,844],[360,480],[568,320],[667,375],[844,390]])for(const large of [false,true])for(const left of [false,true]){
  await page.setViewportSize({width,height});await page.evaluate(([large,left])=>{__app.preferences.largeButtons=large;__app.preferences.leftHanded=left;},[large,left]);await settle();
  const rects=await page.locator('#dpad,#btns .tb,#tpause,#training-tools summary').evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length).map(n=>{const r=n.getBoundingClientRect();return{id:n.id||n.dataset.k||'training',x:r.x,y:r.y,w:r.width,h:r.height};}));
  assert.deepEqual(rects.map(r=>r.id).sort(),['dpad','L','M','H','S','G','T','X','tpause','training'].sort(),'all ten controls are visible');
  for(const r of rects){assert.ok(r.w>=43.9&&r.h>=43.9,JSON.stringify({width,height,r}));assert.ok(r.x>=-.5&&r.y>=-.5&&r.x+r.w<=width+.5&&r.y+r.h<=height+.5,JSON.stringify({width,height,r}));}
  for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];assert.ok(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)<=1||Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)<=1,JSON.stringify({width,height,large,left,a,b}));}
  layouts.push({width,height,large,left,rects});
  if(width===280&&large&&left)await page.screenshot({path:`${out}/280-large-left.png`});
 }
 result.results.push({id:'MOB-05-layouts',count:layouts.length,layouts});
 for(const [width,height] of [[390,844],[667,375]]){
  await page.setViewportSize({width,height});await settle();
  const sizes=await page.evaluate(async()=>{const a=__app,old=a.onRender,sizes=[];try{for(const scale of [1,.875,.75,.625]){a.onRender=()=>{a.renderScale=scale;old();};await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));sizes.push({...a.renderResolution,canvas:[game.width,game.height]});}}finally{a.onRender=old;}return sizes;});
  for(const r of sizes)assert.equal(r.pixels,r.canvas[0]*r.canvas[1],'reported pixels match the real backing store');
  for(let i=1;i<sizes.length;i++)assert.ok(sizes[i].canvas[0]*sizes[i].canvas[1]<sizes[i-1].canvas[0]*sizes[i-1].canvas[1],'each requested scale saves actual canvas pixels');
  result.results.push({id:'MOB-02-pixels',viewport:[width,height],dpr:2,sizes});
 }
 await context.close();
 // Genuine DPR1 reproduces the formerly clamped 405x320 short landscape case.
 const low=await browser.newContext({viewport:{width:667,height:375},deviceScaleFactor:1,isMobile:true,hasTouch:true});const lp=await low.newPage();lp.on('pageerror',e=>result.errors.push(e.message));await open(lp);
 await lp.evaluate(()=>{__app.mode='training';__app.hero=0;__app.foe=__roster.HEROES[1];__app.startFight();__app.st.phase='fight';});
 const dpr1=await lp.evaluate(async()=>{const a=__app,old=a.onRender,s=[];try{for(const scale of [1,.875,.75,.625]){a.onRender=()=>{a.renderScale=scale;old();};await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));s.push({...a.renderResolution,canvas:[game.width,game.height]});}}finally{a.onRender=old;}return s;});
 for(const r of dpr1)assert.equal(r.pixels,r.canvas[0]*r.canvas[1]);
 for(let i=1;i<dpr1.length;i++)assert.ok(dpr1[i].canvas[0]*dpr1[i].canvas[1]<dpr1[i-1].canvas[0]*dpr1[i-1].canvas[1]);result.results.push({id:'MOB-02-DPR1',sizes:dpr1});await low.close();
 const fractional=await browser.newContext({viewport:{width:1140,height:768},deviceScaleFactor:.75,isMobile:true,hasTouch:true});
 const fp=await fractional.newPage();fp.on('pageerror',e=>result.errors.push(e.message));await open(fp);
 await fp.evaluate(()=>{__app.mode='training';__app.hero=0;__app.foe=__roster.HEROES[1];__app.startFight();__app.st.phase='fight';});
 const fractionalSize=await fp.evaluate(async()=>{const a=__app,old=a.onRender;try{a.onRender=()=>{a.renderScale=1;old();};await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return{dpr:devicePixelRatio,arena:a.touchLandscapeLayout.arena,canvas:[game.width,game.height],resolution:a.renderResolution};}finally{a.onRender=old;}});
 assert.equal(fractionalSize.canvas[1],Math.max(320,Math.min(1080,Math.round(fractionalSize.arena.height*.75/8)*8)));
 assert.equal(fractionalSize.resolution.pixels,fractionalSize.canvas[0]*fractionalSize.canvas[1]);
 result.results.push({id:'MOB-02-fractional-DPR',...fractionalSize});await fractional.close();
 const slow=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});const sp=await slow.newPage();sp.on('pageerror',e=>result.errors.push(e.message));await open(sp);
 const delayed=new Set(await sp.evaluate(()=>Object.values(__STAGEPACKS.belem.assets).filter(a=>a.kind!=='audio').map(a=>new URL(a.url,document.baseURI).href)));
 let release;const held=new Promise(r=>release=r);await sp.route('**/*',async route=>{if(delayed.has(route.request().url()))await held;await route.continue().catch(()=>{});});
 await sp.evaluate(()=>{__app.mode='training';__app.hero=0;__app.foe=__roster.HEROES[1];__app.stageId='belem';__app.enterVs();__app.vsT=-1000000;});
 // Hold the scenery beyond the sprite grace period. The old check waited
 // for an impossible state (VS ready with every Belém request still held).
 await sp.waitForTimeout(5500);
 assert.deepEqual(await sp.evaluate(()=>[__app.screen,__app.vsReady,__app.arenaWarm,__stageStatus().ready]),['vs',false,false,false]);
 release();
 await sp.waitForFunction(()=>__app.vsReady&&__app.arenaWarm,null,{timeout:30000});
 assert.equal(await sp.evaluate(()=>__app.arenaUseArt&&__stageStatus().ready),true,'first VS warms the layered stage');
 await sp.evaluate(()=>{
  __app.startFight();__app.st.phase='fight';cancelAnimationFrame(__app.raf);
  __app.fx.big=null;__app.fx.banner=null;__app.fx.shake=0;__app.fx.flash=0;
  const old=__app.onRender;__app.onRender=()=>{__app.renderScale=1;old();};
 });
 const scenePixels=async()=>{
  const pixels=await sp.evaluate(()=>{
   __app.camera=null;__app.render(0);__app.render(0);
   const c=game.getContext('2d');return [...c.getImageData(0,Math.floor(game.height*.15),game.width,Math.max(1,Math.floor(game.height*.12))).data];
  });
  return createHash('sha256').update(Buffer.from(pixels)).digest('hex');
 };
 const firstPixels=await scenePixels();
 await sp.evaluate(()=>{__app.enterVs();__app.vsT=-1000000;});
 await sp.waitForFunction(()=>{__app.render(0);return __app.vsReady&&__app.arenaWarm;},null,{timeout:30000});
 assert.equal(await sp.evaluate(()=>__app.arenaUseArt),true,'next VS reuses full arena');
 await sp.evaluate(()=>{__app.startFight();__app.st.phase='fight';__app.fx.big=null;__app.fx.banner=null;__app.fx.shake=0;__app.fx.flash=0;});
 const repeatPixels=await scenePixels();
 assert.equal(repeatPixels,firstPixels,'same scene pixels in the first and second match');
 result.results.push({id:'MOB-03-slow-network',fullArtFirstVS:true,fullArtNextVS:true,firstPixels,repeatPixels});await slow.close();
 assert.deepEqual(result.errors,[]);result.passed=true;save();console.log(`PASS: five mobile fixes, ${layouts.length} layouts, resize/cancel/blur, click/keyboard/touch, all pixel scales and late arena.`);
}catch(e){result.failure=e.stack;save();throw e;}finally{await browser?.close();server?.kill('SIGTERM');}

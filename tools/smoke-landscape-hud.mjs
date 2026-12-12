import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {resourceHudAreas} from '../src/render/hud-layout.js';
const baseline=process.env.LANDSCAPE_HUD_BASELINE==='1',fullArt=process.env.LANDSCAPE_HUD_FULL_ART!=='0';
const output=process.env.LANDSCAPE_HUD_OUT||'artifacts/landscape-hud/'+(baseline?'before':'after');
const base=process.env.LANDSCAPE_HUD_BASE_URL||'http://127.0.0.1:8898';
await mkdir(output,{recursive:true});let browser,server;const errors=[],results=[];
const intersects=(a,b)=>a.x+a.w>b.x+1&&b.x+b.w>a.x+1&&a.y+a.h>b.y+1&&b.y+b.h>a.y+1;
try{
 if(!process.env.LANDSCAPE_HUD_BASE_URL){let log='';server=spawn(process.execPath,['tools/dev-server.mjs','--port=8898'],{stdio:['ignore','pipe','pipe']});server.stdout.on('data',s=>log+=s);server.stderr.on('data',s=>log+=s);
  for(let i=0;i<200&&!log.includes('Servidor de desenvolvimento');i++)await new Promise(r=>setTimeout(r,50));assert.match(log,/Servidor de desenvolvimento/);}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const p=await context.newPage();p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'/?touch=1'+(fullArt?'':'&sprites=off&stage=off'));await p.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
 await p.evaluate(()=>{__app.mode='training';__app.foe=__roster.HEROES[1];__app.startFight();});
 await p.waitForFunction(()=>__app.screen==='fight'&&__app.st.phase==='fight'&&!__app.paused);
 if(fullArt)await p.waitForFunction(()=>__spriteLoadStatus('franco').parado==='decoded'&&__spriteLoadStatus('belga').parado==='decoded'&&__stageStatus().ready);
 async function measure(width,height,preferences={},suffix=''){
  await p.setViewportSize({width,height});await p.evaluate(prefs=>Object.assign(__app.preferences,{leftHanded:false,largeButtons:false},prefs),preferences);
  await p.waitForTimeout(150);
  const data=await p.evaluate(()=>{const r=document.querySelector('#game').getBoundingClientRect();return{arena:{x:r.x,y:r.y,w:r.width,h:r.height},native:__app.mobilePortrait,paused:__app.paused,targets:[...document.querySelectorAll('#dpad,#btns .tb,#tpause,#training-tools summary,#question')].filter(n=>n.getClientRects().length).map(n=>{const r=n.getBoundingClientRect();return{id:n.id||n.dataset.k||'training',x:r.x,y:r.y,w:r.width,h:r.height};})};});
  const a=data.arena,meters=height>width?[]:resourceHudAreas(!baseline).map(r=>({x:a.x+r.x*a.w/1920,y:a.y+r.y*a.h/1080,w:r.w*a.w/1920,h:r.h*a.h/1080}));
  const overlaps=data.targets.flatMap(t=>meters.filter(m=>intersects(t,m)).map(m=>({target:t.id,rect:t,meter:m})));
  if(!baseline){
   assert.equal(data.paused,false,'rotation preserves live combat');
   for(const t of data.targets)assert.ok(t.w>=44&&t.h>=44&&t.x>=-1&&t.y>=-1&&t.x+t.w<=width+1&&t.y+t.h<=height+1,JSON.stringify({width,height,t}));
   assert.deepEqual(overlaps,[],JSON.stringify({width,height,preferences,overlaps}));
   for(let i=0;i<data.targets.length;i++)for(let j=i+1;j<data.targets.length;j++)assert.ok(!intersects(data.targets[i],data.targets[j]),JSON.stringify({width,height,overlap:[data.targets[i],data.targets[j]]}));
   if(height>width){assert.equal(data.native,true);assert.ok(data.targets.every(t=>t.y>=a.y+a.h-1),'portrait keeps controls below the arena');}
  }
  results.push({width,height,preferences,...data,meters,overlaps});
  await p.screenshot({path:`${output}/${width}x${height}${suffix}.png`});
 }
 for(const [w,h]of [[844,390],[740,320],[667,375],[568,320],[390,844]])await measure(w,h);
 if(!baseline){
  for(const [w,h]of [[844,390],[740,320],[568,320]])await measure(w,h,{leftHanded:true,largeButtons:true},'-left-large');
  await p.setViewportSize({width:844,height:390});await p.evaluate(()=>Object.assign(__app.preferences,{leftHanded:false,largeButtons:false}));await p.waitForTimeout(150);
  const pad=await p.locator('#dpad').boundingBox(),light=await p.locator('[data-k="L"]').boundingBox(),cdp=await context.newCDPSession(p),finger={id:1,x:pad.x+pad.width*.85,y:pad.y+pad.height/2},attack={id:2,x:light.x+light.width/2,y:light.y+light.height/2};
  const before=await p.evaluate(()=>__app.st.f[0].x);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]});await p.waitForFunction(x=>__app.st.f[0].x>x,before);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger,attack]});await p.waitForFunction(()=>__app.st.f[0].move&&document.querySelector('[data-k="L"]').classList.contains('on'),null,{polling:'raf'});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});assert.equal(await p.locator('.tb.on').count(),0);
  await p.locator('#training-tools summary').tap();assert.ok(await p.locator('[data-k="dummy"]').isVisible());await p.locator('#training-tools summary').tap();await p.locator('#tpause').tap();await p.waitForFunction(()=>__app.paused);await p.locator('[data-action="pause-0"]').tap();await p.waitForFunction(()=>!__app.paused);
 }
 assert.deepEqual(errors,[]);await writeFile(output+'/result.json',JSON.stringify({passed:true,baseline,scope:'Chrome touch emulation; real art='+fullArt,results,errors},null,2));console.log(JSON.stringify({passed:true,baseline,views:results.length,overlaps:results.flatMap(r=>r.overlaps.map(o=>({view:`${r.width}x${r.height}`,target:o.target}))),errors}));
}finally{await browser?.close();server?.kill('SIGTERM');}

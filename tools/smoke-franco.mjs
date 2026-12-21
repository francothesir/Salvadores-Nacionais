// Exercise the production renderer, both native facings, mirror costume and touch layout.
import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {installSpriteDrawCapture} from './lib/sprite-draw-capture.mjs';
import franco from '../src/data/characters/franco.js';
import {locomotionPlan} from './smoke-locomotion-plan.mjs';
const out=process.env.FRANCO_ARTIFACT_DIR;
if(!out)throw Error('Set FRANCO_ARTIFACT_DIR to the temporary art/evidence directory.');
await mkdir(out,{recursive:true});
const port=Number(process.env.SMOKE_PORT||8786),base=process.env.FRANCO_BASE_URL||`http://127.0.0.1:${port}`;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
let server;const errors=[],scenes=[];
const tap=(page,id)=>page.locator(`[data-action="${id}"]`).click();
async function open(context){const p=await context.newPage();p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});await p.goto(base+'/?auto=1',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.__app?.frame>10&&!document.getElementById('loading'));return p;}
async function enter(p,foe=1){await tap(p,'training');await tap(p,'pick-0');await tap(p,'confirm-selection');await p.waitForFunction(()=>window.__app.screen==='selectFoe');await tap(p,'pick-'+foe);await tap(p,'confirm-selection');await p.waitForFunction(()=>window.__app.screen==='selectStage');await tap(p,'stage-belem');await tap(p,'confirm-stage');await p.waitForFunction(()=>window.__app.screen==='fight'&&window.__app.st.phase==='fight');}
try{
 if(!process.env.FRANCO_BASE_URL){
  server=spawn(process.execPath,['tools/dev-server.mjs',`--port=${port}`],{stdio:['ignore','pipe','pipe']});let log='';server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
  for(let i=0;i<200&&!log.includes('Servidor de desenvolvimento');i++){if(server.exitCode!==null)throw Error(log);await new Promise(r=>setTimeout(r,50));}assert.ok(log.includes('Servidor de desenvolvimento'),log);
 }
 const desktop=await browser.newContext({viewport:{width:1280,height:720}}),p=await open(desktop);await enter(p);
 await p.evaluate(()=>{const a=window.__app;cancelAnimationFrame(a.raf);a.dummy=0;});
 await p.evaluate(installSpriteDrawCapture,{drawsKey:'__francoDraws',compositesKey:'__francoCompositedLayers',renderWidth:768*.768,cellSize:768});
 const actions=await p.evaluate(()=>Object.keys(window.__SPRITES.franco));assert.equal(actions.length,44);
 for(const face of [1,-1])for(const action of actions){
  const pack=face>0?'franco':'franco-esquerda';
  await p.evaluate(({face,action})=>{
   const a=window.__app,f=a.st.f[0],o=a.st.f[1],key=action.replace('golpe-','').replace('-turbo',''),b=f.ch.moves[key];
   const states={parado:'idle',andar:'walk','andar-tras':'walk',correr:'run',agachar:'crouch',pulo:'air',recuo:'backdash','escape-agarrao':'tech','recuperacao-rolamento':'techroll','defesa-em-pe':'guard','defesa-agachado':'guard','defesa-no-ar':'blockstun','dano-alto':'hitstun','dano-baixo':'hitstun','dano-no-ar':'air_hit',caido:'knockdown',levantar:'wakeup',tonto:'crumple',vitoria:'win'};
   a.st.phase='fight';a.st.freeze=0;a.st.ents=[];a.fx.parts=[];a.fx.pops=[];a.fx.big=null;a.fx.banner=null;a.fx.shake=0;a.fx.flash=0;
   Object.assign(o,{x:face>0?1900:500,y:0,state:'idle',sf:0,move:null,moveKey:null});
   Object.assign(f,{x:1200,y:['pulo','defesa-no-ar','dano-no-ar'].includes(action)?260:0,vy:0,vx:(action==='andar-tras'?-face:face)*4,face,alt:false,state:action.startsWith('golpe-')?'attack':states[action],sf:0,stun:24,move:b?(action.endsWith('-turbo')?b.turbo:b):null,moveKey:b?key:null,hitstop:0,crouchBlock:['dano-baixo','defesa-agachado'].includes(action),airGuard:false,comboHits:1});
   f.res.finale=false;a.render();
  },{face,action});
  await p.waitForFunction(({pack,action})=>{window.__app.render();return window.__spriteLoadStatus(pack)[action]==='decoded';},{pack,action});
  const stride=locomotionPlan(franco,action,{frames:franco.spriteCycleFrames[action],face});
  const walk = action === 'andar' ? franco.spriteWalkDrawings : null;
  const sample=await p.evaluate(({action,stride,walk})=>{
   const a=window.__app,f=a.st.f[0],baseState=f.state,seen=new Set(),size=new Set();let draws=0,layerDraws=0;
   const duration=stride?.length||f.move?.total||({parado:80,agachar:13,pulo:60,recuo:29,'escape-agarrao':21,'recuperacao-rolamento':25,'defesa-em-pe':13,'defesa-agachado':13,'defesa-no-ar':13,'dano-alto':25,'dano-baixo':25,'dano-no-ar':49,caido:19,levantar:15,tonto:63,vitoria:37}[action]);
   f.spriteSource={x:f.x};
   for(let sf=0;sf<duration;sf++){
    f.sf=sf;f.state=baseState;f.stun=Math.max(0,24-sf);
    if(stride){f.x=stride[sf].x;f.vx=stride[sf].vx;f.spriteSource.x=f.x;}
    if(action==='recuo' && sf>=21){f.state='idle';f.sf=sf-21;}
    if(action==='dano-no-ar')f.vy=24-sf;
    if(action==='pulo'){if(sf<4){f.state='prejump';f.y=0;}else if(sf<57){f.state='air';f.y=260;f.vy=36-(sf-4)*72/52;}else{f.state='land';f.y=0;f.sf=sf-57;f.landFrames=3;}}
    window.__francoDraws=[];window.__francoCompositedLayers.clear();a.render();
    for(const d of window.__francoDraws){
     if(d.layer&&!window.__francoCompositedLayers.has(d.layer))throw Error(action+' body layer never reached the game canvas');
     if(d.sourceWidth===9216){
      if(stride){
       const time=stride[sf].distanceClock;
       const expected=walk ? walk[Math.floor(time+1e-7)%walk.length] : Math.floor((time%stride.length)/stride.length*12);
       if(d.index!==expected)throw Error(action+' SF '+sf+' expected '+expected+', got '+d.index);
      }
      seen.add(d.index);draws++;if(d.layer)layerDraws++;
     }
     size.add(d.width+','+d.height);
    }
   }
   delete f.spriteSource;
   return{indices:[...seen].sort((a,b)=>a-b),sizes:[...size],draws,layerDraws,...(stride?{travel:stride.at(-1).x-stride[0].x,distanceClocks:stride.map(s=>s.distanceClock)}:{})};
  },{action,stride,walk});
  const expected = action === 'recuo' ? [0,1,2,6,7,8,9,10,11] : Array.from({length:12},(_,i)=>i);
  assert.deepEqual(sample.indices,expected,pack+'/'+action+' uses every approved drawing');assert.equal(sample.sizes.length,1,action+' fixed size');assert.ok(sample.draws>0);
  if(action==='golpe-blindado')assert.ok(sample.layerDraws>0,pack+' armored drawings were observed and composited');
  scenes.push({pack,action,...sample});
  if(['parado','andar','correr','agachar','pulo','golpe-5H','golpe-SA3','vitoria'].includes(action))await p.screenshot({path:`${out}/${pack}-${action}.png`});
 }
 // Run real AI-controlled combat after the exhaustive renderer checks.
 await p.evaluate(()=>{const a=window.__app;a.startFight();a.dummy=2;a.run();});await p.waitForTimeout(12000);await p.screenshot({path:out+'/combate-real.png'});
 await desktop.close();
 const mobile=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2}),m=await open(mobile);await enter(m,0);
 assert.equal(await m.evaluate(()=>window.__app.st.f[1].alt),true);await m.waitForTimeout(10000);await m.screenshot({path:out+'/espelho-mobile.png'});
 const frame=await m.evaluate(()=>{window.__rotationMatch=__app.st;return __app.st.frame;});await m.setViewportSize({width:390,height:844});await m.waitForFunction(frame=>window.__app.mobilePortrait&&!__app.systemPaused&&!__app.paused&&__app.st.frame>frame,frame);assert.equal(await m.evaluate(()=>__app.st===window.__rotationMatch),true);assert.ok(await m.locator('#arcade-deck').isVisible());await m.screenshot({path:out+'/espelho-mobile-portrait.png'});await mobile.close();
 assert.deepEqual(errors,[]);
 const report = {passed:true,sequences:scenes.length,drawings:scenes.reduce((s,c)=>s+c.indices.length,0),scenes,errors};
 await writeFile(out+'/resultado.json',JSON.stringify(report,null,2));
 console.log(`PASS: ${report.sequences} sequences, ${report.drawings} actual body drawings, fixed render size, both facings, live combat and mobile mirror costume.`);
}finally{await browser.close();server?.kill('SIGTERM');}

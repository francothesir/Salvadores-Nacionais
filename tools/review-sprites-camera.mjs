import {chromium} from 'playwright-core';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const option=name=>process.argv.find(arg=>arg.startsWith('--'+name+'='))?.slice(name.length+3);
const base=(option('base')||'http://127.0.0.1:8893').replace(/\/$/,'');
const game=option('game')||'/dist/revisao.html';
const out=process.argv[2];await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const p=await browser.newPage({viewport:{width:1280,height:720},...(process.argv.includes('--touch')?{isMobile:true,hasTouch:true}:{})}),errors=[],scenes=[];p.on('pageerror',e=>errors.push(e.message));
try{
 if(!process.argv.includes('--skip-sky')){
 await p.goto(base+'/qa/sky-review.html');await p.waitForFunction(()=>!!window.renderReview);
 for(const fade of [false,true])for(const prepare of [false,true])for(const zoom of [.4,.65,1]){
  const result=await p.evaluate(opts=>renderReview(opts),{fade,prepare,zoom,x:zoom===.4?-800:340});
  await p.screenshot({path:`${out}/rio-${fade?'depois':'antes'}-${prepare?'prepared':'raw'}-${zoom}.png`});scenes.push(result);
 }
 if(process.argv.includes('--sky-only')){assert.deepEqual(errors,[]);await fs.writeFile(`${out}/ceu.json`,JSON.stringify({passed:true,errors,scenes},null,2));await browser.close();process.exit(0);}
 }
 await p.goto(base+game);
 await p.waitForFunction(()=>window.__app?.frame>10&&!document.getElementById('loading'),{},{timeout:90000});
 const tap=action=>p.locator('[data-action="'+action+'"]').click();
 await tap('training');await tap('pick-7');await tap('confirm-selection');await p.waitForFunction(()=>__app.screen==='selectFoe');
 await tap('pick-1');await tap('confirm-selection');await p.waitForFunction(()=>__app.screen==='selectStage');await tap('stage-rio');await tap('confirm-stage');
 await p.waitForFunction(()=>__app.screen==='fight'&&__app.st.phase==='fight',{},{timeout:90000});
 await p.evaluate(()=>{const a=__app;cancelAnimationFrame(a.raf);a.dummy=0;a.st.phase='fight';a.st.freeze=0;});
 for(const face of [1,-1])for(const action of ['defesa-agachado','golpe-5S','golpe-5S-turbo','golpe-6S','golpe-6S-turbo','golpe-4S','golpe-4S-turbo','golpe-jS','golpe-SA1','golpe-click']){
  await p.evaluate(({face,action})=>{
   const a=__app,f=a.st.f[0],o=a.st.f[1],key=action.slice(6).replace(/-turbo$/,''),base=f.ch.moves[key],m=action.endsWith('-turbo')?base?.turbo:base;
   a.st.ents=[];a.fx.parts=[];a.fx.pops=[];a.fx.big=null;a.fx.banner=null;a.fx.shake=0;a.fx.flash=0;
   Object.assign(o,{x:2200,state:'idle',y:0,move:null,moveKey:null});
   Object.assign(f,{face,state:m?'attack':'guard',crouchBlock:!m,y:action==='golpe-jS'?300:0,x:1200,vy:0,vx:0,sf:m?(m.spawn[0]?.at??8):12,move:m,moveKey:m?key:null,hitstop:0,alt:false,spriteSource:{}});a.render();
  },{face,action});
  const source=action.replace(/-turbo$/,'');
  await p.waitForFunction(source=>{__app.render();return __spriteLoadStatus('dney')[source]==='decoded';},source,{timeout:90000});
  const state=await p.evaluate(()=>{const f=__app.st.f[0];f.spriteSource={};__app.render();return{pose:__spritePresentationStatus(f),camera:__app.camera};});
  assert.equal(state.pose.pack,'dney');assert.equal(state.pose.action,source);scenes.push({face,action,...state});
  await p.screenshot({path:`${out}/dney-${action}-${face}.png`});
 }
 // Observe the real painted body transform, independently of the zoom and facing.
 await p.evaluate(()=>{
  const draw=CanvasRenderingContext2D.prototype.drawImage;
  window.__bodyTransforms=[];
  CanvasRenderingContext2D.prototype.drawImage=function(...args){
   if(args.length===9&&Math.abs(args[5]/args[7]+.5)<1e-5&&Math.abs(args[6]/args[8]+700/768)<1e-5){
    const m=this.getTransform();__bodyTransforms.push({sx:Math.hypot(m.a,m.b),sy:Math.hypot(m.c,m.d),width:args[7],height:args[8]});
   }
   return draw.apply(this,args);
  };
 });
 for(const hero of [2,5]){
  await p.evaluate(hero=>{const a=__app;a.hero=hero;a.foe=__roster.HEROES[1];a.paused=false;a.systemPaused=false;a.enterVs();a.render();},hero);
  await p.waitForFunction(()=>{__app.render();return __app.vsReady&&__app.arenaWarm;},null,{timeout:90000});
  await p.evaluate(()=>{const a=__app;if(a.screen==='vs')a.startFight();a.st.phase='fight';a.st.freeze=0;a.fx.parts=[];a.fx.pops=[];a.fx.big=null;a.fx.banner=null;a.fx.shake=0;a.fx.flash=0;});
  for(const state of hero===2?['idle','prejump','land','run']:['blockstun'])for(const sf of hero===2?[0,3]:[0,20,60]){
   await p.evaluate(({state,sf})=>{const a=__app,f=a.st.f[0];Object.assign(f,{state,sf,y:0,vy:0,vx:state==='run'?8:0,crouchBlock:state==='blockstun',stun:20,landFrames:3,move:null,moveKey:null,hitstop:0,spriteSource:{}});a.render();}, {state,sf});
   await p.waitForFunction(()=>{__app.render();const pose=__spritePresentationStatus(__app.st.f[0]);return pose&&!pose.preview&&__spriteLoadStatus(pose.pack)[pose.action]==='decoded';},null,{timeout:90000});
   const result=await p.evaluate(()=>{const f=__app.st.f[0];f.spriteSource={};__bodyTransforms=[];__app.render();return{id:f.ch.id,state:f.state,sf:f.sf,pose:__spritePresentationStatus(f),bodyTransforms:__bodyTransforms};});
   assert.ok(result.bodyTransforms.length,'painted body reached the renderer');
   for(const tr of result.bodyTransforms){assert.ok(Math.abs(tr.sx-tr.sy)<1e-5);assert.equal(tr.width,tr.height);}
   if(hero===5){assert.equal(result.pose.action,'defesa-agachado');assert.equal(result.pose.index,4);}
   scenes.push(result);await p.screenshot({path:`${out}/${result.id}-${state}-${sf}.png`});
  }
 }
 for(const layout of [{width:1280,height:720},{width:390,height:844}]){
  await p.setViewportSize(layout);await p.evaluate(()=>{const a=__app;a.paused=false;a.systemPaused=false;const f=a.st.f[0];Object.assign(f,{state:'air',y:1400,vy:0,move:null,moveKey:null,sf:20,spriteSource:{}});for(let i=0;i<90;i++)a.render();});
  scenes.push(await p.evaluate(()=>({layout:[innerWidth,innerHeight],camera:__app.camera,pose:__spritePresentationStatus(__app.st.f[0])})));
  await p.screenshot({path:`${out}/rio-salto-extremo-${layout.width}.png`});
 }
 assert.deepEqual(errors,[]);await fs.writeFile(`${out}/navegador.json`,JSON.stringify({passed:true,errors,scenes},null,2));
}finally{await browser.close();}

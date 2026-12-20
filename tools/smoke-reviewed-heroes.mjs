import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {HERO_ART_ACTIONS} from '../src/data/hero-art-actions.js';
import {HEROES} from '../src/data/characters/index.js';
import {installSpriteDrawCapture} from './lib/sprite-draw-capture.mjs';
import {locomotionPlan} from './smoke-locomotion-plan.mjs';
const option=n=>process.argv.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3);
const base=option('base'),out=option('output');if(!base||!out)throw Error('Use --base=http://localhost:port --output=evidence-directory');
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true}),errors=[],scenes=[];
const network=[],diagnostics=[],runtimeDocuments=[],pending=new Map();let activePage,currentAction=null,periodic,passed=false,failure;
const checkpoint=()=>fs.writeFile(path.join(out,'resultado.json'),JSON.stringify({passed,sequences:scenes.length,errors,scenes,currentAction,failure,diagnostics,network,runtimeDocuments,pendingRequests:[...pending.values()]},null,2)+'\n');
async function snapshot(label){
 if(!activePage||activePage.isClosed())return;
 try{
  const state=await activePage.evaluate(({pack,action})=>{
   const app=window.__app,f=app?.st?.f?.[0],diagnostic=window.__spriteLoadingDiagnostics?.();
   return {screen:app?.screen,vsReady:app?.vsReady,arenaWarm:app?.arenaWarm,vsLoad:app?.vsLoad,frame:app?.frame,matchFrame:app?.st?.frame,paused:app?.paused,systemPaused:app?.systemPaused,
    fighter:f&&{id:f.ch.id,state:f.state,sf:f.sf,face:f.face,x:f.x,y:f.y,moveKey:f.moveKey},drawn:f&&window.__spritePresentationStatus?.(f),status:pack&&window.__spriteLoadStatus?.(pack),
    strip:diagnostic?.packs?.[pack]?.strips?.[action],pack:diagnostic?.packs?.[pack],worker:window.__spriteWorkerStatus?.(),transport:window.__assetLoadStatus?.(),canvas:(()=>{const c=document.getElementById('game');return c&&{width:c.width,height:c.height,css:c.getBoundingClientRect().toJSON()};})()};
  },currentAction||{});
  diagnostics.push({label,at:new Date().toISOString(),currentAction:{...currentAction},state,pendingRequests:[...pending.values()]});await checkpoint();
 }catch(error){diagnostics.push({label,diagnosticError:error.message});}
}

try{
 for(const id of ['majis','chapuh','dney']){
  const context=await browser.newContext({viewport:{width:1280,height:720}}),p=await context.newPage();activePage=p;currentAction={id,phase:'menus'};p.setDefaultTimeout(90000);
  p.on('request',r=>pending.set(r,{url:r.url(),type:r.resourceType(),startedAt:Date.now()}));p.on('requestfinished',r=>pending.delete(r));p.on('requestfailed',r=>{network.push({event:'requestfailed',url:r.url(),error:r.failure()?.errorText,at:Date.now()});pending.delete(r);});
  p.on('response',r=>{if(r.url().includes('/sprites/')||r.status()>=400)network.push({event:'response',status:r.status(),url:r.url(),at:Date.now()});});
  p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
  const tap=action=>p.locator('[data-action="'+action+'"]').click();
  // The legacy page redirects with JavaScript. Its CDP response body may be
  // discarded during that navigation; record the final runtime document instead.
  const redirectedDocument=id==='majis'?p.waitForResponse(r=>r.request().isNavigationRequest()&&new URL(r.url()).pathname.endsWith('/index.html')):null;
  const documentResponse=await p.goto(base+(id==='majis'?'/dist/salvadores-nacionais.html?auto=1':'/?auto=1'));
  const runtimeDocument=redirectedDocument?await redirectedDocument:documentResponse;
  runtimeDocuments.push({hero:id,url:runtimeDocument.url(),status:runtimeDocument.status(),sha256:createHash('sha256').update(await runtimeDocument.body()).digest('hex')});
  await p.waitForFunction(()=>window.__app?.frame>10&&!document.getElementById('loading'));
  if(id==='majis'){assert.equal(new URL(p.url()).pathname.endsWith('/index.html'),true);assert.equal(new URL(p.url()).search,'?auto=1');}
  await tap('training');await tap('pick-'+HEROES.findIndex(ch=>ch.id===id));await tap('confirm-selection');await p.waitForFunction(()=>__app.screen==='selectFoe');
  // Trunks uses a different cell size, so his idle cannot be counted as a
  // twelve-frame sample of the hero under review.
  const rival = await p.evaluate(()=>__app.foes.findIndex(character=>character.id==='trunks'));
  assert.ok(rival>=0,'Trunks is available in Training');
  await tap('pick-'+rival);await tap('confirm-selection');await p.waitForFunction(()=>__app.screen==='selectStage');await tap('stage-belem');await tap('confirm-stage');
  await p.waitForFunction(()=>__app.screen==='fight'&&__app.st.phase==='fight');
  await p.evaluate(()=>{const a=__app;cancelAnimationFrame(a.raf);a.dummy=0;});
  await p.evaluate(installSpriteDrawCapture,{drawsKey:'__heroDraws',compositesKey:'__heroCompositedLayers',renderWidths:[...new Set([768,...Object.values(HERO_ART_ACTIONS[id]||{}).flatMap(facings=>Object.values(facings).map(item=>768*item.runtimeScale))])]});
  // Prime a real low recovery so isolation is checked independently of the
  // random autoplay pose that happened to be active when the RAF was stopped.
  if(id==='majis'){
   currentAction={id,pack:'majis-hd12',action:'golpe-2S',phase:'prime-low-recovery'};
   await p.evaluate(()=>{const a=__app,f=a.st.f[0],m=f.ch.moves['2S'];Object.assign(f,{x:1000,y:0,face:1,state:'attack',sf:m.total-1,move:m,moveKey:'2S',hitstop:0});a.st.f[1].x=1900;a.render();});
   await p.waitForFunction(()=>{__app.render();const v=__spritePresentationStatus(__app.st.f[0]);return v?.action==='golpe-2S'&&!v.preview;});
   const recovery=await p.evaluate(()=>{const f=__app.st.f[0];Object.assign(f,{state:'crouch',sf:0,move:null,moveKey:null});__app.render();return __spritePresentationStatus(f)?.requested;});
   assert.equal(recovery,'golpe-2S','a real low recovery retains its approved final drawing');
  }
  const files=(await fs.readdir('production/sprites/final/'+id)).filter(f=>f.endsWith('.webp')&&!f.startsWith('__first-')).sort();
  for(const file of files){
   const action=file.slice(0,-5),authored=HERO_ART_ACTIONS[id]?.[action]?.right,pack=authored?.pack||id,meta=await sharp('production/sprites/final/'+pack+'/'+file).metadata(),frames=meta.width/meta.height;
   currentAction={id,action,pack,file,phase:'request-native',startedAt:new Date().toISOString()};await checkpoint();
   await p.evaluate(action=>{
    const a=__app,f=a.st.f[0],o=a.st.f[1],key=action.replace('golpe-',''),move=f.ch.moves[key];
    const states={parado:'idle',andar:'walk','andar-tras':'walk',correr:'run',agachar:'crouch',pulo:'air',recuo:'backdash','escape-agarrao':'tech','recuperacao-rolamento':'techroll','defesa-em-pe':'guard','defesa-agachado':'guard','defesa-no-ar':'blockstun','dano-alto':'hitstun','dano-baixo':'hitstun','dano-no-ar':'air_hit',caido:'knockdown',levantar:'wakeup',tonto:'dizzy',vitoria:'win'};
    a.st.phase='fight';a.st.freeze=0;a.st.ents=[];a.fx.parts=[];a.fx.pops=[];a.fx.big=null;a.fx.banner=null;a.fx.shake=0;a.fx.flash=0;
    Object.assign(o,{x:1900,y:0,state:'idle',sf:0,move:null,moveKey:null});
    Object.assign(f,{x:1000,y:['pulo','defesa-no-ar','dano-no-ar'].includes(action)?260:0,vy:0,vx:action==='andar-tras'?-5:5,face:1,alt:false,state:move?'attack':states[action],sf:0,stun:24,move:move||null,moveKey:move?key:null,hitstop:0,holdT:0,crouchBlock:['dano-baixo','defesa-agachado'].includes(action),airGuard:false,rollDir:1,sj:false,comboHits:2});
    // Each isolated action starts a new presentation owner; an earlier low
    // attack recovery must not replace the strip this fixture is requesting.
    f.spriteSource={x:f.x};
    a.render();
   },action);
   if(id==='majis'&&action==='agachar')assert.equal(await p.evaluate(()=>__spritePresentationStatus(__app.st.f[0])?.requested),'agachar','isolated crouch requests its own strip after low recovery');
   await snapshot('native-demand');periodic=setInterval(()=>{void snapshot('waiting-native');},5000);
   try{await p.waitForFunction(({pack,action})=>{__app.render();return __spriteLoadStatus(pack)[action]==='decoded';},{pack,action});}finally{clearInterval(periodic);periodic=null;}
   currentAction.phase='sample-native';
   const stride=locomotionPlan(HEROES.find(ch=>ch.id===id),action,{frames:80,origin:1000});
   const seen=await p.evaluate(({action,cell,width,renderWidth,timeline,cycleFrames,timingMode,stride})=>{
    const a=__app,f=a.st.f[0],indices=new Set(),sizes=new Set(),duration=f.move?.total||80;
    const expected=new Set();let layerDraws=0;
    // The first cold episode keeps its original artwork. Sample a fresh
    // presentation owner only after the requested texture has decoded.
    f.spriteSource={x:f.x};
    for(let sf=0;sf<duration;sf++){
     if(stride){f.x=stride[sf].x;f.vx=stride[sf].vx;f.spriteSource.x=f.x;}
     f.sf=sf;f.stun=Math.max(0,24-sf);if(action==='pulo'||action==='dano-no-ar')f.vy=36-sf*72/(duration-1);
     if(action==='pulo'&&timingMode==='physics') {
      // Observe the whole authored jump, not only its airborne middle drawings.
      if(sf<4)Object.assign(f,{state:'prejump',sf,y:0,vy:0});
      else if(sf<duration-3)Object.assign(f,{state:'air',sf:sf-4,y:260,vy:36-(sf-4)*72/(duration-8)});
      else Object.assign(f,{state:'land',sf:sf-(duration-3),y:0,vy:0,landFrames:3});
     }
     window.__heroDraws=[];window.__heroCompositedLayers.clear();a.render();
     const current=new Set();
     for(const d of __heroDraws)if(d.cell===cell&&d.sourceWidth===width&&Math.abs(d.width-renderWidth)<.001){
      if(d.layer&&!window.__heroCompositedLayers.has(d.layer))throw Error(action+' body layer never reached the game canvas');
      if(d.layer)layerDraws++;current.add(d.index);indices.add(d.index);sizes.add(d.width+','+d.height);
     }
     if(timeline){
      const clock=stride?Math.floor(stride[sf].distanceClock + 1e-7):action==='defesa-no-ar'?sf+3:sf;
      const at=cycleFrames?clock%cycleFrames:Math.min(clock,timeline.sfToDrawing.length-1);
      const index=f.move?.hold?.at===sf&&timeline.hold?timeline.hold.drawings[0]:timeline.sfToDrawing[at];
      expected.add(index);
      if(current.size!==1||!current.has(index))throw Error(action+' SF '+sf+' should draw '+index+', got '+[...current]);
     }
    }
    delete f.spriteSource;
    return {indices:[...indices].sort((a,b)=>a-b),expected:[...expected].sort((a,b)=>a-b),sizes:[...sizes],layerDraws,...(stride?{travel:stride.at(-1).x-stride[0].x,distanceClocks:stride.map(s=>s.distanceClock)}:{})};
   },{action,cell:meta.height,width:meta.width,renderWidth:768*(authored?.runtimeScale||1),timeline:authored?.timeline,cycleFrames:authored?.cycleFrames,timingMode:authored?.timingMode,stride});
   const expected=authored?.timeline?seen.expected:Array.from({length:frames},(_,i)=>i).filter(i=>!(id==='dney'&&action==='agachar'&&i===3));
   assert.deepEqual(seen.indices,expected,id+'/'+action);assert.deepEqual(seen.sizes,[Array(2).fill(768*(authored?.runtimeScale||1)).join(',')],id+'/'+action+' fixed destination scale');scenes.push({id,action,frames,pack,...seen});
   currentAction.phase='passed';await checkpoint();console.log('PASS reviewed',id,action,pack);
   if(action==='golpe-blindado')assert.ok(seen.layerDraws>0,id+' armored drawings were observed and composited');
   if(['agachar','parado','golpe-5S','golpe-SA3','vitoria'].includes(action))await p.screenshot({path:path.join(out,id+'-'+action+'.png')});
  }
  // Native left idles and alternate costumes must reach the actual game canvas.
  currentAction={id,phase:'native-left-idle'};await checkpoint();
  const nativeIdle=HERO_ART_ACTIONS[id]?.parado?.left;
  if(nativeIdle){
   currentAction={id,action:'parado',pack:nativeIdle.pack,face:-1,phase:'native-left-idle',startedAt:new Date().toISOString()};await checkpoint();
   await p.evaluate(()=>{const a=__app,f=a.st.f[0];Object.assign(f,{state:'idle',sf:0,face:-1,alt:false,y:0,move:null,moveKey:null});a.render();});
   await snapshot('native-left-demand');periodic=setInterval(()=>{void snapshot('waiting-native-left');},5000);
   try{await p.waitForFunction(pack=>{__app.render();return __spriteLoadStatus(pack).parado==='decoded';},nativeIdle.pack);}finally{clearInterval(periodic);periodic=null;}
   const seen=await p.evaluate(renderWidth=>{const a=__app,f=a.st.f[0],indices=new Set(),sizes=new Set();f.spriteSource={};for(let sf=0;sf<80;sf++){f.sf=sf;__heroDraws=[];__heroCompositedLayers.clear();a.render();for(const d of __heroDraws)if(d.sourceWidth===9216&&d.cell===768&&Math.abs(d.width-renderWidth)<.001){if(d.layer&&!__heroCompositedLayers.has(d.layer))throw Error('Native left idle never composited');indices.add(d.index);sizes.add(d.width+','+d.height);}}delete f.spriteSource;return{indices:[...indices].sort((a,b)=>a-b),sizes:[...sizes]};},768*nativeIdle.runtimeScale);
   assert.deepEqual(seen.indices,Array.from({length:12},(_,i)=>i),id+' native left idle');
   assert.deepEqual(seen.sizes,[Array(2).fill(768*nativeIdle.runtimeScale).join(',')]);
   await p.screenshot({path:path.join(out,id+'-native-left-idle.png')});
   await p.evaluate(()=>{__app.st.f[0].alt=true;__app.render();});await p.waitForTimeout(500);await p.evaluate(()=>__app.render());
   await p.screenshot({path:path.join(out,id+'-native-left-alternate.png')});
  }
  currentAction={id,phase:'combat'};await checkpoint();
  await p.evaluate(()=>{const a=__app;a.startFight();a.dummy=2;a.run();});await p.waitForTimeout(8000);await p.screenshot({path:path.join(out,id+'-combate.png')});await context.close();
 }
 assert.deepEqual(errors,[]);assert.equal(scenes.length,122);
 passed=true;currentAction=null;await checkpoint();
 console.log('PASS: 122 hero actions plus approved native left idles use their real source drawings at fixed per-delivery scale.');
}catch(error){failure={message:error.message,stack:error.stack};await snapshot('failure');if(activePage&&!activePage.isClosed())try{await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}throw error;}finally{clearInterval(periodic);await checkpoint();await browser.close();}

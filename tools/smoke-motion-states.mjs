import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {reviewedMotion} from '../src/data/hero-art-review.js';
import {SYS} from '../src/data/system.js';
import {installSpriteDrawCapture} from './lib/sprite-draw-capture.mjs';
import {locomotionPlan} from './smoke-locomotion-plan.mjs';

const [base,review,out]=process.argv.slice(2);
const reviewData=JSON.parse(await readFile(review));
const actions=reviewData.actions.map(row=>reviewedMotion(row.character,row.action,row));
const hash=async()=>createHash('sha256').update(await readFile('dist/salvadores-nacionais.html')).digest('hex');
const before=await hash();
const states={andar:'walk','andar-tras':'walk',correr:'run','defesa-em-pe':'guard','defesa-agachado':'guard','defesa-no-ar':'air',
 'dano-alto':'hitstun','dano-baixo':'hitstun','dano-no-ar':'air_hit',recuo:'backdash','escape-agarrao':'tech',
 'recuperacao-rolamento':'techroll','recuperacao-rolamento-tras':'techroll',caido:'knockdown',levantar:'wakeup',tonto:'dizzy','tonto-colapso':'crumple',vitoria:'win'};
function inputs(row,ch){
 const {action}=row,face=row.direction==='left'?-1:1;
 const speed=SYS.JUMP.vy*ch.jumpScale;
 if(action==='pulo'){
  const pre=Array.from({length:SYS.JUMP.pre},(_,sf)=>({state:'prejump',sf,y:0,vy:0}));
  const air=Array.from({length:21},(_,sf)=>({state:'air',sf,y:180,vy:speed-sf*speed/10}));
  const land=Array.from({length:SYS.JUMP.land},(_,sf)=>({state:'land',sf,y:0,vy:0,landFrames:SYS.JUMP.land}));
  return [...pre,...air,...land];
 }
 const length=row.timeline?.sfToDrawing.length??12;
 const stride=locomotionPlan(ch,action,{frames:length,face});
 return Array.from({length},(_,sf)=>({state:states[action],sf,x:1200,face,vx:0,...stride?.[sf],
   y:['dano-no-ar','defesa-no-ar'].includes(action)?180:0,vy:action==='dano-no-ar'?24-sf*48/11:0,
   airGuard:action==='defesa-no-ar',stun:12-sf,crouchBlock:['defesa-agachado','dano-baixo'].includes(action),
   rollDir:action==='recuperacao-rolamento-tras'?-1:1}));
}
await mkdir(out,{recursive:true});
const scenes=[],errors=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try{
 for(const mobile of [false,true]){
  for(const hero of ['majis','chapuh','dney']){
   const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile,
    ...(mobile?{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36'}:{})});
   try{
    const page=await context.newPage();
    page.setDefaultTimeout(40000);
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('response',response=>{if(response.status()>=400&&!response.url().endsWith('/favicon.ico'))errors.push(response.status()+' '+response.url());});
    const pick=async id=>{const button=page.locator('[data-action="'+id+'"]');if(mobile)await button.tap();else await button.click();};
    await page.goto(base+(mobile?'?touch=1':''));
    await page.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
    await pick('training');
    const heroIndex=await page.evaluate(hero=>__roster.HEROES.findIndex(h=>h.id===hero),hero);
    await pick('pick-'+heroIndex);await pick('confirm-selection');
    const foe=await page.evaluate(()=>__app.foes.findIndex(h=>h.id==='trunks'));
    await pick('pick-'+foe);await pick('confirm-selection');
    await pick('stage-belem');await pick('confirm-stage');
    await page.waitForFunction(()=>__app.screen==='fight'&&__app.st?.phase==='fight');
    const ch=await page.evaluate(()=>{cancelAnimationFrame(__app.raf);__app.dummy=0;const c=__app.st.f[0].ch;return{jumpScale:c.jumpScale||1,walkF:c.walkF,walkB:c.walkB};});
    await page.evaluate(installSpriteDrawCapture,{drawsKey:'__motion',compositesKey:'__motionLayers',renderWidths:[...new Set(actions.map(row=>(row.runtimeScale??.768)*768))],cellSize:768});
    for(const row of actions.filter(v=>v.character===hero)){
     const face=row.direction==='left'?-1:1,plan=inputs(row,ch);
     await page.evaluate(({first,face})=>{
       const app=__app,[a,b]=app.st.f;app.st.phase='fight';app.st.freeze=0;app.st.ents=[];app.fx.parts=[];app.fx.pops=[];app.fx.shake=0;
       Object.assign(b,{state:'idle',sf:0,x:1800,y:0,move:null});
       Object.assign(a,{move:null,moveKey:null,alt:false,x:1200,face,airGuard:false,hitstop:0,...first,spriteSource:{x:first.x??1200}});
       app.render();
     },{first:plan[0],face});
     await page.waitForFunction(({pack,action})=>{const status=__spriteLoadStatus(pack)[action];if(status==='failed')throw Error('Failed sprite '+pack+'/'+action);return status==='decoded';},row);
     const observed=await page.evaluate(({plan,face})=>{
      const app=__app,a=app.st.f[0];a.spriteSource={x:plan[0].x??1200};
      const captured=[];
      for(const input of plan){
       Object.assign(a,{...input,face,move:null,moveKey:null});
       a.spriteSource.x=a.x;
       window.__motion=[];window.__motionLayers.clear();app.render();
       const draws=__motion.filter(d=>d.sourceWidth===9216&&(!d.layer||__motionLayers.has(d.layer)));
       captured.push([...new Set(draws.map(d=>d.index))]);
      }
      return captured;
     },{plan,face});
     assert.ok(observed.every(indices=>indices.length===1),JSON.stringify({row,observed}));
     const indexes=observed.flat(),all=[...new Set(indexes)].sort((a,b)=>a-b);
     assert.deepEqual(all,Array.from({length:12},(_,i)=>i),[hero,row.direction,row.action].join('/'));
     if(row.timeline)assert.deepEqual(indexes,plan.map((p,i)=>row.timeline.sfToDrawing[p.distanceClock==null?i:Math.floor(p.distanceClock + 1e-7)%row.timeline.sfToDrawing.length]));
     scenes.push({hero,action:row.action,direction:row.direction,mobile,indexes});
     if(['correr','pulo','dano-no-ar','defesa-agachado'].includes(row.action)&&row.direction==='right'){
      await page.evaluate(({plan,n})=>{const app=__app,a=app.st.f[0];a.spriteSource={x:plan[0].x??1200};for(const input of plan.slice(0,n+1)){Object.assign(a,input);a.spriteSource.x=a.x;app.render();}},{plan,n:Math.floor(plan.length/2)});
      await page.screenshot({path:out+'/'+[mobile?'toque':'pc',hero,row.action].join('-')+'.png'});
     }
     console.log('PASS',mobile?'toque':'pc',hero,row.direction,row.action);
    }
   }finally{await context.close();}
  }
 }
 assert.deepEqual(errors,[]);
 assert.equal(await hash(),before);
 assert.equal(scenes.length,actions.length*2);
 await writeFile(out+'/result.json',JSON.stringify({passed:true,htmlSha256:before,scenes},null,2));
}finally{await browser.close();}

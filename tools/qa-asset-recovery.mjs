import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {HEROES,BOSSES} from '../src/data/characters/index.js';
import {spritePacksFor} from '../src/render/sprites.js';
const arg=(name,fallback)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)||fallback;
const base=arg('base','http://127.0.0.1:8925').replace(/\/$/,''),out=arg('out','artifacts/fixes-published-20261213/loading/browser');
const expectedHtml=arg('expected-html-sha256','');
await mkdir(out,{recursive:true});
const report={passed:false,startedAt:new Date().toISOString(),base,scope:'Chrome headless touch emulation; real 8s worker and 20s versus production deadlines; browser-only injected network/worker failures; no physical-device or performance certification',cases:[],failures:[]};
const save=()=>writeFile(out+'/result.json',JSON.stringify(report,null,2)+'\n');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
report.browser=browser.version();
function pairMetadata(hero='dney',foe='zanata'){
 const chars=[HEROES.find(ch=>ch.id===hero),[...HEROES,...BOSSES].find(ch=>ch.id===foe)];assert.ok(chars.every(Boolean));
 return {hero,foe,packs:[...new Set(chars.flatMap(spritePacksFor))]};
}
async function runCase(name,run,{stallWorker=false}={}){
 const result={name,passed:false,events:[],snapshots:[]};report.cases.push(result);await save();
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 if(stallWorker)await context.addInitScript(()=>{
  const NativeWorker=window.Worker;window.__qaDroppedWorkerMessages=[];window.__qaTerminatedWorkers=0;
  window.Worker=class extends NativeWorker {
   postMessage(message,...args){window.__qaDroppedWorkerMessages.push({id:message?.id,url:message?.url,at:performance.now()});}
   terminate(){window.__qaTerminatedWorkers++;return super.terminate();}
  };
 });
 const page=await context.newPage();page.setDefaultTimeout(60000);let cleanup=false;
 const intentional=new Set();
 page.on('pageerror',error=>result.events.push({event:'pageerror',message:error.message}));
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))result.events.push({event:'http',status:r.status(),url:r.url(),intentional:intentional.has(r.url())});});
 page.on('requestfailed',r=>result.events.push({event:'requestfailed',url:r.url(),message:r.failure()?.errorText,intentional:intentional.has(r.url())||cleanup}));
 const snapshot=async label=>{
  const state=await page.evaluate(()=>({screen:__app.screen,vsReady:__app.vsReady,arenaWarm:__app.arenaWarm,vsLoad:__app.vsLoad,vsToken:__app.vsToken,paused:__app.paused,systemPaused:__app.systemPaused,frame:__app.frame,matchFrame:__app.st?.frame,fighters:__app.st?.f.map(f=>f.ch.id),worker:__spriteWorkerStatus(),transport:__assetLoadStatus()}));
  result.snapshots.push({label,at:new Date().toISOString(),state});await save();return state;
 };
 async function enter(hero='dney',foe='zanata',retry=false){await page.evaluate(({hero,foe,retry})=>{const a=__app;Object.assign(a,{hero:__roster.HEROES.findIndex(ch=>ch.id===hero),foe:[...__roster.HEROES,...__roster.BOSSES].find(ch=>ch.id===foe),mode:'training',paused:false,systemPaused:false,sub:null});a.enterVs(retry);},{hero,foe,retry});}
 async function urls(meta=pairMetadata()){
  return page.evaluate(({packs})=>packs.flatMap(id=>{
   const url=__SPRITES[id]?.parado,preview=window.__SPRITEPOSTERS?.[id]?.parado;
   return [url&&{id,kind:'native',url:new URL(url,location.href).href},preview&&{id,kind:'preview',url:new URL(preview,location.href).href}].filter(Boolean);
  }),meta);
 }
 async function advancing(expected=['dney','zanata']){
  await page.waitForFunction(()=>__app.screen==='fight'&&__app.st.phase==='fight'&&!__app.paused&&!__app.systemPaused);
  assert.deepEqual(await page.evaluate(()=>__app.st.f.map(f=>f.ch.id)),expected);
  const start=await page.evaluate(()=>{window.__qaMatch=__app.st;return __app.st.frame;});
  await page.waitForFunction(frame=>__app.st===window.__qaMatch&&__app.st.frame>frame,start,{timeout:5000,polling:'raf'});
  await page.screenshot({path:out+'/'+name+'-fight.png'});return snapshot('fight-advancing');
 }
 try{
  const response=await page.goto(base+'/?touch=1');assert.ok(response?.ok());result.htmlSha256=createHash('sha256').update(await response.body()).digest('hex');
  if(expectedHtml)assert.equal(result.htmlSha256,expectedHtml,'published HTML identity');
  await page.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
  // The production diagnostic ring intentionally holds only100 events. Capture
  // retries while they happen instead of requiring a cold-load event to survive
  // hundreds of later arena/cache events until the first rendered fight.
  await page.evaluate(()=>{window.__qaRetryTrace=[];window.__qaRetrySeen=new Set();setInterval(()=>{for(const event of __assetLoadStatus().history){if(event.event!=='retry')continue;const key=JSON.stringify(event);if(!__qaRetrySeen.has(key)){__qaRetrySeen.add(key);__qaRetryTrace.push(event);}}},10);});
  await run({page,context,result,intentional,snapshot,enter,urls,advancing});
  assert.deepEqual(result.events.filter(e=>e.event==='pageerror'||(e.event==='http'&&!e.intentional)),[]);
  result.passed=true;console.log('PASS recovery',name);
 }catch(error){result.failure=error.stack;report.failures.push({name,message:error.message});try{await snapshot('failure');await page.screenshot({path:out+'/'+name+'-failure.png',timeout:5000});}catch{}throw error;}
 finally{cleanup=true;await context.close();await save();}
}
try{
 await runCase('http503-automatic',async({page,result,intentional,snapshot,enter,urls,advancing})=>{
  const target=(await urls()).find(item=>item.id==='dney-hd12'&&item.kind==='native');assert.ok(target,'Dney authored idle exists');intentional.add(target.url);let requests=0;
  await page.route(target.url,async route=>{requests++;if(requests===1)await route.fulfill({status:503,headers:{'Retry-After':'1'},body:'injected temporary unavailability'});else await route.continue();});
  const started=Date.now();await enter();await advancing();
  await page.waitForFunction(({id,url})=>__spriteLoadStatus(id).parado==='decoded'&&window.__qaRetryTrace.some(e=>e.event==='retry'&&e.status===503&&new URL(e.url,location.href).href===url),target);
  result.elapsedMs=Date.now()-started;result.target=target;result.requests=requests;result.retryTrace=await page.evaluate(()=>__qaRetryTrace);assert.ok(requests>=2);await snapshot('native-recovered-after503');
 });
 await runCase('worker-timeout-fallback',async({page,result,snapshot,enter,advancing})=>{
  const started=Date.now();await enter();await advancing();
  await page.waitForFunction(()=>__spriteWorkerStatus().disabled&&__spriteWorkerStatus().lastError?.code==='worker-timeout'&&__spriteLoadStatus('dney-hd12').parado==='decoded',null,{timeout:30000});
  result.elapsedMs=Date.now()-started;result.dropped=await page.evaluate(()=>__qaDroppedWorkerMessages);assert.ok(result.dropped.length>0);assert.ok(await page.evaluate(()=>__qaTerminatedWorkers>0));
  await snapshot('worker-terminated-real-body-ready');
 },{stallWorker:true});
 await runCase('persistent-failure-explicit-retry',async({page,result,intentional,snapshot,enter,urls,advancing})=>{
  const targets=await urls();assert.ok(targets.some(i=>i.kind==='native'));assert.ok(targets.some(i=>i.kind==='preview'));
  const blocked=new Set(targets.map(t=>t.url));for(const url of blocked)intentional.add(url);let healthy=false;const counts={};
  await page.route('**/*',async route=>{const url=route.request().url();if(!healthy&&blocked.has(url)){counts[url]=(counts[url]||0)+1;await route.fulfill({status:503,body:'injected persistent body/preview failure'});}else await route.continue();});
  const started=Date.now();await enter();await page.waitForFunction(()=>__app.vsLoad?.phase==='failed',null,{timeout:35000});
  const failed=await snapshot('bounded-failure-without-body');assert.equal(failed.screen,'vs');assert.equal(failed.vsReady,false);assert.ok(failed.vsLoad.elapsedMs>=20000);
  assert.ok(failed.vsLoad.readiness.fighters.every(f=>!f.ready),'no placeholder or wrong-face body can open the gate');
  const retry=page.locator('[data-action="retry-loading"]');assert.ok(await retry.isVisible());assert.ok(await page.locator('[data-action="back"]').isVisible());
  await page.screenshot({path:out+'/persistent-retry-controls.png'});result.failedAfterMs=Date.now()-started;result.injectedCounts=counts;
  healthy=true;const token=failed.vsToken;await retry.tap();await page.waitForFunction(old=>__app.vsToken>old,token);await advancing();await snapshot('same-pair-recovered-via-visible-retry');
 });
 await runCase('cancel-and-reselect',async({page,result,intentional,snapshot,enter,urls,advancing})=>{
  const target=(await urls()).find(i=>i.id==='dney-hd12'&&i.kind==='native');assert.ok(target);intentional.add(target.url);const held=[];
  await page.route(target.url,route=>new Promise(resolve=>{held.push({route,resolve});}));await enter();
  await page.waitForFunction(()=>__app.screen==='vs');
  const deadline=Date.now()+10000;while(!held.length&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,50));assert.ok(held.length,'old selection has an actual request in flight');
  const old=await snapshot('old-selection-held');await enter('majis','belga');assert.ok(await page.evaluate(token=>__app.vsToken>token,old.vsToken));
  for(const item of held){try{await item.route.continue();}catch(error){result.events.push({event:'cancelled-route-release',intentional:true,message:error.message});}item.resolve();}
  await advancing(['majis','belga']);assert.notEqual(await page.evaluate(()=>__spriteLoadStatus('dney-hd12').parado),'decoded','stale old-body result remains inactive');
  await snapshot('new-pair-kept-old-body-inactive');result.heldRequests=held.length;
 });
 report.passed=true;
}catch(error){process.exitCode=1;console.error(error.stack);}
finally{report.finishedAt=new Date().toISOString();await save();await browser.close();}
console.log(JSON.stringify({passed:report.passed,cases:report.cases.map(c=>({name:c.name,passed:c.passed})),failures:report.failures,result:out+'/result.json'}));

import fs from 'node:fs';
import {createServer} from 'node:http';
import {readFileSync,createReadStream,statSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
const baseDir=path.dirname(path.dirname(fileURLToPath(import.meta.url))),ROOT=path.join(baseDir,'artifacts/combat-fixes/browser');
fs.mkdirSync(ROOT,{recursive:true});fs.mkdirSync(path.join(ROOT,'evidencias'),{recursive:true});
const focus=!process.argv.includes('--full'),profile=process.argv.includes('--profile'),reportFile=profile?'navegador-profile.json':focus?'navegador-reteste.json':'navegador.json';
const server=createServer((req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://x').pathname),p=path.resolve(baseDir,'.'+(pathname==='/'?'/dist/salvadores-nacionais.html':pathname));
  if(!p.startsWith(baseDir+path.sep)||!statSync(p).isFile())throw Error('404');
  const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png','.ogg':'audio/ogg','.wav':'audio/wav','.ttf':'font/ttf','.svg':'image/svg+xml'}[path.extname(p)]||'application/octet-stream';
  res.writeHead(200,{'Content-Type':mime});createReadStream(p).pipe(res);
 }catch{res.writeHead(404);res.end();}
}).listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));
let browser;
const report={environment:{platform:os.platform(),arch:os.arch(),cpu:os.cpus()[0]?.model,headless:true,physicalDevice:false},errors:[],responses:[],performance:[]};
try{
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
 report.environment.browser=browser.version();
 const page=await browser.newPage({viewport:{width:1280,height:720}});page.on('pageerror',e=>report.errors.push(e.message));
 await page.goto(`http://127.0.0.1:${server.address().port}/${profile?'dist/profiling.html':''}?auto`);
 await page.waitForFunction(()=>window.__app?.screen==='title'&&!document.querySelector('#loading'),null,{timeout:60000});
 async function setup(hero,foe){
  await page.evaluate(([hero,foe])=>{
   const app=__app;app.screen='title';app.mode='versus';app.hero=hero;app.foe=[...__roster.HEROES,...__roster.BOSSES].find(x=>x.id===foe);app.enterVs();
  },[hero,foe]);
  await page.waitForFunction(()=>__app.vsReady&&__app.arenaWarm,null,{timeout:60000});
  await page.evaluate(async()=>{
   __app.startFight();__app.st.phase='fight';__app.paused=false;__app.p1brain=null;
   __app.__audit=[];
   if(!__app.__originalRecord){__app.__originalRecord=__app.playtest.recordStep.bind(__app.playtest);__app.playtest.recordStep=(st,a,b)=>{for(const e of st.events)if(e.t==='move'&&e.side===0)__app.__audit.push({time:performance.now(),key:e.key,frame:st.frame});__app.__originalRecord(st,a,b);};}
  });
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 }
 await setup(0,'belga');
 report.responses.push(await page.evaluate(async()=>{
  const dev=await import('/src/ui/devices.js');const target=new EventTarget(),d=dev.createDevices(target);
  for(const type of ['keydown','keyup']){const e=new KeyboardEvent(type,{code:'KeyJ'});target.dispatchEvent(e);}
  return{kind:'isolated-browser-event-pipeline',stored:!!d.pressed.L,logical:dev.readInput(d).L,versusLogical:dev.readInputFrom(d,'kb').L};
 }));
 report.responses.push(await page.evaluate(async()=>{
  __app.__audit.length=0;
  window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',bubbles:true}));
  window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyJ',bubbles:true}));
  await new Promise(r=>setTimeout(r,100));
  return{kind:'same-task-keyboard-tap-full-app',moves:[...__app.__audit]};
 }));
 await setup(0,'belga');
 await page.keyboard.down('j');await new Promise(r=>setTimeout(r,45));await page.keyboard.up('j');
 report.responses.push(await page.evaluate(()=>({kind:'45ms-keyboard-hold-full-app',moves:[...__app.__audit]})));

 // Verify a partial app recording with the same source replay module used by CLI.
 await page.evaluate(async()=>{
  __app.playtest.begin({source:'browser-combat-regression'});
  for(let i=0;i<200;i++)__app.tick();
  const data=__app.playtest.stop(),{replayMatch}=await import('/src/core/replay.js');
  const replay=replayMatch(data.matches[0],data.inputColumns);
  if(replay.frame!==data.matches[0].frames.at(-1).frame)throw Error('Browser replay frame mismatch');
 });

 report.replayVerified=true;
 await page.setViewportSize({width:844,height:390});
 const touchSession=await page.context().newCDPSession(page);
 await touchSession.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await page.evaluate(()=>document.documentElement.classList.add('touch'));
 await setup(2,'belga');
 await page.evaluate(()=>{__app.render();cancelAnimationFrame(__app.raf);__app.__audit=[];});
 const button=await page.locator('#btns [data-k="S"]').boundingBox();
 await touchSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
 await touchSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const touchResult=await page.evaluate(()=>{__app.tick();const result={kind:'touch-down-up-between-ticks',key:__app.st.f[0].moveKey,moves:[...__app.__audit]};__app.run();return result;});
 report.responses.push(touchResult);
 if(touchResult.key!=='5S')throw Error('Touch tap between ticks was lost');
 await touchSession.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 if(!report.responses[1].moves.some(e=>e.key==='5L'))throw Error('A short keyboard tap was lost by the full app');
 if(report.responses[0].logical!==1)throw Error('Isolated keyboard pipeline lost a tap');
 const cases=profile?[{hero:7,foe:'majis',mobile:true}]:focus?[{hero:2,foe:'chapuh',mobile:true},{hero:7,foe:'majis',mobile:true},{hero:2,foe:'chapuh',mobile:true},{hero:7,foe:'majis',mobile:true},{hero:0,foe:'franco',mobile:false}]:[...[0,1,2,3,4,5,6,7].map(i=>({hero:i,foe:['franco','belga','majis','trunks','ryuchi','mdep','chapuh','dney'][i],mobile:false})),{hero:0,foe:'djabo',mobile:false},{hero:2,foe:'chapuh',mobile:true},{hero:7,foe:'majis',mobile:true}];
 for(const cfg of cases){
  await page.setViewportSize(cfg.mobile?{width:844,height:390}:{width:1280,height:720});
  await page.evaluate(mobile=>document.documentElement.classList.toggle('touch',mobile),cfg.mobile);
  await setup(cfg.hero,cfg.foe);
  await page.evaluate(async()=>{const {createBrain}=await import('/src/core/ai.js');__app.p1brain=createBrain(2);__app.level=2;});
  // Warm fight states for two seconds, then measure five seconds, separately.
  await new Promise(r=>setTimeout(r,2000));
  const profiler=profile?await page.context().newCDPSession(page):null;
  if(profiler){await profiler.send('Profiler.enable');await profiler.send('Profiler.start');}
  const data=await page.evaluate(async()=>{
   const samples=[],long=[],start=performance.now(),frame=__app.st.frame;let prev=null;
   const obs=new PerformanceObserver(list=>long.push(...list.getEntries().map(x=>x.duration)));obs.observe({type:'longtask'});
   await new Promise(resolve=>{function next(t){if(prev!==null)samples.push(t-prev);prev=t;if(t-start<5000)requestAnimationFrame(next);else resolve();}requestAnimationFrame(next);});
   obs.disconnect();const elapsed=performance.now()-start,sorted=[...samples].sort((a,b)=>a-b),q=p=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))];
   return{durationMs:elapsed,frames:samples.length,simTicksPerSecond:(__app.st.frame-frame)/(elapsed/1000),p50:q(.5),p95:q(.95),p99:q(.99),worst:Math.max(...samples),over20:samples.filter(x=>x>20).length,over33:samples.filter(x=>x>33.4).length,longTasks:long,samples,renderScale:__app.renderScale,renderBudget:__app.renderBudget};
  });
  report.performance.push({...cfg,...data});console.log(JSON.stringify({...cfg,...data,samples:undefined}));
  if(profiler){const {profile:p}=await profiler.send('Profiler.stop');writeFileSync(path.join(ROOT,'evidencias/cpu-profile.json'),JSON.stringify(p));const counts={};for(const id of p.samples||[])counts[id]=(counts[id]||0)+1;report.cpuHotspots=p.nodes.map(n=>({function:n.callFrame.functionName,url:n.callFrame.url,line:n.callFrame.lineNumber+1,samples:counts[n.id]||0})).sort((a,b)=>b.samples-a.samples).slice(0,25);}
  if(cfg.mobile)await page.screenshot({path:path.join(ROOT,'evidencias',`navegador-${cfg.hero}-${cfg.foe}.png`)});
  writeFileSync(path.join(ROOT,'evidencias',reportFile),JSON.stringify(report,null,2));
 }
}catch(e){report.errors.push(e.stack);process.exitCode=1;}
finally{writeFileSync(path.join(ROOT,'evidencias',reportFile),JSON.stringify(report,null,2));await browser?.close();server.close();}

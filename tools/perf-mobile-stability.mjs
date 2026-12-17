// Comparative mobile diagnostics; headless scheduling does not certify phone FPS.
import {chromium} from 'playwright-core';
import fs from 'node:fs';
const arg=(n,d)=>process.argv.find(a=>a.startsWith(`--${n}=`))?.slice(n.length+3)||d;
const out=arg('output','artifacts/mobile-stability/performance.json');fs.mkdirSync(out.slice(0,out.lastIndexOf('/')),{recursive:true});
const report={method:'Same published encoding/assets, seed and encounters; real Chrome headless; synthetic CPU and DPR; warmed VS before timing. Not physical phone/GPU/power.',cases:[],errors:[]};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});report.browser=browser.version();
const configs=[
{id:'portrait-franco-cpu1',w:390,h:844,dpr:2,cpu:1,hero:'franco',foe:'franco',stage:'belem'},
{id:'portrait-franco-cpu4',w:390,h:844,dpr:2,cpu:4,hero:'franco',foe:'franco',stage:'belem'},
{id:'landscape-chapuh-cpu1',w:844,h:390,dpr:2,cpu:1,hero:'chapuh',foe:'chapuh',stage:'belem'},
{id:'short-landscape-franco-cpu6',w:667,h:375,dpr:1,cpu:6,hero:'franco',foe:'franco',stage:'belem',secs:20},
{id:'landscape-djabo-cpu4',w:844,h:390,dpr:2,cpu:4,hero:'dney',foe:'djabo',stage:'inferno'}
];
const save=()=>fs.writeFileSync(out,JSON.stringify(report,null,2));
async function sample(page,secs){return page.evaluate(secs=>new Promise(resolve=>{
 const start=performance.now(),initial=window.__app?.st?.frame,frames=[],callbacks=[],long=[],scales=[],presentations=[];
 let last=null,lastCallback=null,id,run=true,scaleKey='',nextPresentation=0;
 const observer=new PerformanceObserver(list=>{for(const e of list.getEntries())if(e.startTime>=start)long.push({start:e.startTime,duration:e.duration});});observer.observe({type:'longtask'});
 function frame(t){
  const now=performance.now();
  if(t>=start){if(last!==null)frames.push(t-last);last=t;if(lastCallback!==null)callbacks.push(now-lastCallback);lastCallback=now;}
  const a=window.__app,c=document.querySelector('#game');
  if(a&&c){const key=[a.renderScale,c.width,c.height].join('/');if(key!==scaleKey){scaleKey=key;scales.push({ms:now-start,scale:a.renderScale,budget:a.renderBudget,canvas:[c.width,c.height]});}
   if(now>=nextPresentation){nextPresentation=now+500;presentations.push({ms:now-start,actors:a.st.f.map(f=>({id:f.ch.id,state:f.state,presentation:__spritePresentationStatus(f)})),transport:__assetLoadStatus().queued,worker:__spriteWorkerStatus()});}
  }
  if(run)id=requestAnimationFrame(frame);
 }
 id=requestAnimationFrame(frame);
 setTimeout(()=>{run=false;cancelAnimationFrame(id);observer.disconnect();const end=performance.now();
  const stats=values=>{const s=[...values].sort((a,b)=>a-b);return{n:s.length,median:s[Math.floor(s.length*.5)],p95:s[Math.floor(s.length*.95)],p99:s[Math.floor(s.length*.99)],max:s.at(-1),over25ms:s.filter(x=>x>25).length,over50ms:s.filter(x=>x>50).length};};
  resolve({durationMs:end-start,raf:stats(frames),callbacks:stats(callbacks),longTasks:long.length,longTaskMs:long.reduce((n,e)=>n+e.duration,0),long,simHz:initial===undefined?null:(__app.st.frame-initial)/((end-start)/1000),scales,presentations});
 },secs*1000);
}),secs);}
try{
 for(const config of configs)for(const variant of ['baseline','candidate']){
  const url=arg(variant,'');if(!url)throw Error('--baseline and --candidate URLs required');
  const context=await browser.newContext({viewport:{width:config.w,height:config.h},deviceScaleFactor:config.dpr,isMobile:true,hasTouch:true});
  const page=await context.newPage();page.setDefaultTimeout(120000);page.on('pageerror',e=>report.errors.push({id:config.id,variant,error:e.message}));
  const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:config.cpu});
  await page.goto('about:blank');const baseline=await sample(page,2);await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
  await page.goto(url,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__startupStatus?.phase==='ready'&&__app.frame>5);
  await page.evaluate(config=>{const a=__app,all=[...__roster.HEROES,...__roster.BOSSES];a.mode='training';a.autoplay=true;a.hero=__roster.HEROES.findIndex(h=>h.id===config.hero);a.foe=all.find(h=>h.id===config.foe);a.stageId=config.stage;a.dummy=2;a.enterVs();a.vsT=-1000000;},config);
  await page.waitForFunction(stage=>__app.vsReady&&__app.arenaWarm&&(stage==='belem'?__stageStatus().ready:__stageArtStatus(stage).ready),config.stage);
  if(await page.evaluate(()=>__app.arenaUseArt===false)){await page.evaluate(()=>{__app.enterVs();__app.vsT=-1000000;});await page.waitForFunction(()=>__app.vsReady&&__app.arenaWarm&&__app.arenaUseArt);}
  await page.waitForFunction(()=>{const t=__assetLoadStatus(),w=__spriteWorkerStatus();return t.active===0&&t.queued===0&&w.pending===0&&w.queued===0;});
  await page.evaluate(()=>{__app.startFight();__app.st.phase='fight';__app.st.rng.setState(12345);__app.dummy=2;});
  await page.waitForTimeout(1200);await cdp.send('Emulation.setCPUThrottlingRate',{rate:config.cpu});
  const measure=await sample(page,config.secs||12);report.cases.push({...config,variant,url,baseline,measure});save();
  console.log(JSON.stringify({id:config.id,variant,raf:measure.raf,simHz:measure.simHz,scales:measure.scales}));
  await context.close();
 }
 if(report.errors.length)throw Error('Page errors during benchmark');
}catch(e){report.failure=e.stack;save();throw e;}finally{save();await browser.close();}

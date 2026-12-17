import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const opt=(n,d)=>process.argv.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3)||d;
const root=opt('root',''),base=opt('url','http://127.0.0.1:8918/'),out=opt('output','artifacts/audio-release/browser');fs.mkdirSync(out,{recursive:true});
let server,browser,p;const results=[],errors=[];const tap=(p,id)=>p.locator(`[data-action="${id}"]`).click();
// Audio playback advances independently of requestAnimationFrame in headless CI.
async function played(p,id){
 const deadline=Date.now()+20000;let status;
 do{status=await p.evaluate(()=>__soundtrackStatus());if(status.playing&&(!id||status.track===id))return status;await p.waitForTimeout(100);}while(Date.now()<deadline);
 throw new Error('Music did not start: '+JSON.stringify({expected:id,status}));
}
try{
 if(root){let ready=false;server=spawn(process.execPath,['tools/serve-site.mjs','--root='+root,'--port=8918'],{stdio:['ignore','pipe','inherit']});server.stdout.on('data',s=>{if(String(s).includes('Site on'))ready=true;});for(let i=0;i<100&&!ready;i++)await new Promise(r=>setTimeout(r,100));assert.ok(ready);}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1280,height:720}});
 await ctx.addInitScript(()=>{const Native=window.Audio;window.Audio=function(...args){const a=new Native(...args);window.__musicMedia=a;return a;};});
 p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'?audioLab=1');await p.waitForFunction(()=>window.__app?.frame>10&&!document.querySelector('#loading'));
 assert.ok(await p.evaluate(()=>document.createElement('audio').canPlayType('audio/mp4; codecs="mp4a.40.2"')), 'Audio delivery verification requires a browser with AAC playback support');
 const catalog=await p.evaluate(()=>window.__SOUNDTRACK);assert.equal(Object.keys(catalog).length,12);assert.ok(catalog['on-the-radar'].duration>130&&catalog['on-the-radar'].duration<132);assert.ok(catalog['ser-a-cica']);
 const delivered=await p.evaluate(async()=>Promise.all(Object.entries(window.__SOUNDTRACK).map(async([id,t])=>{const r=await fetch(t.url,{method:'HEAD'});return{id,status:r.status};})));assert.ok(delivered.every(r=>r.status>=200&&r.status<300));results.push({allTracksDelivered:delivered});
 const range=await p.evaluate(async()=>{const r=await fetch(Object.values(__SOUNDTRACK)[0].url,{headers:{Range:'bytes=16-31'}});return {status:r.status,range:r.headers.get('content-range'),length:(await r.arrayBuffer()).byteLength};});assert.equal(range.status,206);assert.equal(range.length,16);assert.match(range.range,/^bytes 16-31\//);results.push({streamSeeking:true});
 const revision=await p.locator('meta[name="sn-build"]').getAttribute('content');assert.match(revision,/^[a-f0-9]{12}$/);results.push({revision,catalog:Object.keys(catalog),trunksCut:true});
 await tap(p,'story');await tap(p,'pick-2');await tap(p,'confirm-selection');await played(p,'7x7');const began=await p.evaluate(()=>__musicMedia.currentTime);await p.waitForTimeout(350);assert.ok(await p.evaluate(t=>__musicMedia.currentTime>t,began));results.push({mediaTimeAdvances:true});
 await p.evaluate(()=>{__musicMedia.currentTime=__musicMedia.duration-.12;});await played(p,'bpp');results.push({storyAlternation:true,realEnded:true});
 await p.evaluate(()=>{__app.screen='title';});await p.waitForFunction(()=>document.querySelector('[data-action="versus"]'));await tap(p,'versus');await tap(p,'pick-2');await tap(p,'confirm-selection');await tap(p,'pick-3');await tap(p,'confirm-selection');await p.waitForFunction(()=>__app.screen==='selectStage');await tap(p,'stage-rio');await tap(p,'confirm-stage');
 const first=await played(p);await p.evaluate(()=>{__musicMedia.currentTime=__musicMedia.duration-.12;});await p.waitForFunction(owner=>__soundtrackStatus().playing&&__soundtrackStatus().owner!==owner,first.owner,{timeout:20000,polling:100});results.push({versusAlternation:true,first:first.owner,next:await p.evaluate(()=>__soundtrackStatus().owner)});
 await p.waitForFunction(()=>__app.screen==='fight'&&__app.st.phase==='fight',null,{timeout:120000,polling:100});await p.waitForTimeout(150);
 // A fresh dummy match cannot inherit a CPU jump/attack/projectile from Versus.
 await p.evaluate(()=>{__app.mode='training';__app.dummy=0;__app.startFight();});
 await p.waitForFunction(()=>__app.st.phase==='fight'&&__fighterAudioStatus().ready,null,{timeout:20000,polling:100});await p.waitForTimeout(200);
 await p.evaluate(()=>{__app.st.f[0].x=600;__app.st.f[1].x=1900;});
 const before=await p.evaluate(()=>__fighterAudioStatus());for(const key of ['j','k','l','j','k','l']){await p.keyboard.press(key);await p.waitForTimeout(600);}const after=await p.evaluate(()=>__fighterAudioStatus());results.push({missCues:{before:before.counts,after:after.counts}});assert.equal(after.played,before.played);results.push({sixMissesSilent:true,menuSoundsAbsent:true});
 for(let i=0;i<3;i++){await p.evaluate(()=>{__app.st.f[0].x=850;__app.st.f[1].x=990;});await p.keyboard.press('j');await p.waitForTimeout(650);}
 const contact=await p.evaluate(()=>__fighterAudioStatus());for(const suffix of ['','-b','-c'])assert.ok((contact.counts['impact-light'+suffix]||0)>(after.counts['impact-light'+suffix]||0));results.push({contactTakes:true,playing:await p.evaluate(()=>__soundtrackStatus())});
 await p.keyboard.press('Enter');await p.waitForTimeout(120);assert.equal(await p.evaluate(()=>__musicMedia.paused),true);await tap(p,'pause-0');await played(p);results.push({pauseResume:true});
 await p.screenshot({path:out+'/combat.png'});assert.deepEqual(errors,[]);fs.writeFileSync(out+'/result.json',JSON.stringify({results,errors},null,2));console.log(JSON.stringify({results,errors},null,2));
}catch(e){const diagnostic=await p?.evaluate(()=>({status:window.__soundtrackStatus?.(),screen:window.__app?.screen,frame:window.__app?.frame,fighterAudio:window.__fighterAudioStatus?.(),fighters:window.__app?.st?.f.map(f=>({id:f.ch.id,state:f.state,x:f.x,y:f.y})),hidden:document.hidden,media:{src:window.__musicMedia?.currentSrc,error:window.__musicMedia?.error?.message,errorCode:window.__musicMedia?.error?.code,network:window.__musicMedia?.networkState,aac:document.createElement('audio').canPlayType('audio/mp4; codecs="mp4a.40.2"'),ready:window.__musicMedia?.readyState,paused:window.__musicMedia?.paused}})).catch(()=>null);await p?.screenshot({path:out+'/failure.png'}).catch(()=>{});fs.writeFileSync(out+'/failure.json',JSON.stringify({error:e.stack,diagnostic,results,errors},null,2));throw e;}finally{await browser?.close();server?.kill();}

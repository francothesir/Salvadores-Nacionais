import {chromium} from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const base=process.env.QA_URL||'http://127.0.0.1:8000',out=path.resolve('artifacts/visual-18points');fs.mkdirSync(out,{recursive:true});
const result={base,method:'Native Chrome headless, viewport1440x810; training setup injected. Stage audio deliberately blocked to bound memory in graphics-only review.',errors:[],scenes:[]};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disk-cache-size=1','--media-cache-size=1']});
async function load(mobile=false){const context=await browser.newContext(mobile?{viewport:{width:844,height:390},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:810}});await context.route('**/*.ogg*',r=>r.abort());const p=await context.newPage();p.setDefaultTimeout(90000);p.on('pageerror',e=>result.errors.push(e.message));await p.goto(base);await p.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));await p.evaluate(async()=>window.qa={...(await import('/src/core/match.js')),...(await import('/src/core/fighter.js'))});return{context,p};}
async function enter(p,hero,foe,stage){await p.evaluate(({hero,foe,stage})=>{__app.mode='training';__app.hero=hero;__app.foe=[...__roster.HEROES,...__roster.BOSSES].find(c=>c.id===foe);__app.stageId=stage;__app.enterVs();},{hero,foe,stage});await p.waitForFunction(()=>__app.vsReady&&__app.arenaWarm);await p.evaluate(()=>__app.startFight());await p.waitForFunction(()=>__app.st.phase==='fight'&&!__app.fx.big);await p.waitForTimeout(300);await p.evaluate(()=>cancelAnimationFrame(__app.raf));}
async function shot(p,name){await p.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:84});}
try{
 for(const[stage,foe]of[['belem','zanata'],['palco','chupetinha'],['banheiros','pavanassi'],['aeroporto','fujao'],['mansao','pai-fujao'],['washington','laranjao'],['inferno','djabo']]){
  console.log('ARENA',stage);const{context,p}=await load();await enter(p,5,foe,stage);await shot(p,stage+'-ground');
  const trace=await p.evaluate(async()=>{const a=__app,s=a.st,rows=[];window.peakImage=null;let peak=0;for(let t=0;t<82;t++){qa.step(s,{y:t===0||t===20?1:0},{});a.frame++;a.render();await new Promise(r=>setTimeout(r,5));if(s.f[0].y>peak){peak=s.f[0].y;peakImage=document.querySelector('canvas').toDataURL('image/jpeg',.84);}rows.push({t,y:s.f[0].y,camera:a.camera});}return rows;});
  fs.writeFileSync(out+'/'+stage+'-aerial.jpg',Buffer.from((await p.evaluate(()=>peakImage)).split(',')[1],'base64'));
  for(const[label,x1,x2]of[['left',110,500],['right',2100,2490]]){await p.evaluate(({x1,x2})=>{__app.st.f=__app.st.initialChars.map((ch,i)=>qa.createFighter(ch,i,i?x2:x1));__app.fx.parts=[];__app.fx.pops=[];__app.fx.shake=0;__app.camera=null;__app.render();},{x1,x2});await p.waitForTimeout(80);await p.evaluate(()=>__app.render());await shot(p,stage+'-'+label);}
  const shake=await p.evaluate(()=>{__app.fx.shake=30;const f=__app.st.f[0];return{x:f.x,y:f.y,camera:__app.camera};});await p.evaluate(()=>__app.render());await shot(p,stage+'-shake');
  result.scenes.push({stage,trace,shake,status:await p.evaluate(()=>({sprites:__app.st.f.map(f=>__spritePresentationStatus(f)),camera:__app.camera,stage:__stageArtStatus(__app.stageId)}))});await context.close();
 }
 const{context,p}=await load(true);await enter(p,5,'pai-fujao','mansao');await shot(p,'mobile-landscape-ground');
 await p.keyboard.press('w',{delay:50}); // RAF is controlled, step the actual simulator for the framing capture.
 await p.evaluate(async()=>{const a=__app,s=a.st;window.peakImage=null;let peak=0;for(let t=0;t<65;t++){qa.step(s,{y:t===0||t===20?1:0},{});a.frame++;a.render();await new Promise(r=>setTimeout(r,4));if(s.f[0].y>peak){peak=s.f[0].y;peakImage=document.querySelector('canvas').toDataURL('image/jpeg',.84);}}});
 fs.writeFileSync(out+'/mobile-landscape-aerial-canvas.jpg',Buffer.from((await p.evaluate(()=>peakImage)).split(',')[1],'base64'));
 await p.setViewportSize({width:390,height:844});await p.evaluate(()=>__app.render());await shot(p,'mobile-portrait');await context.close();
 assert.deepEqual(result.errors,[]);fs.writeFileSync(out+'/result.json',JSON.stringify(result,null,2));console.log('DONE',result.scenes.length,'arenas',result.errors);
}catch(e){result.failure=e.stack;fs.writeFileSync(out+'/result.json',JSON.stringify(result,null,2));throw e;}finally{await browser.close();}

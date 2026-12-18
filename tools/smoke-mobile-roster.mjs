import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {HEROES,BOSSES} from '../src/data/characters/index.js';
import {HERO_ART_ACTIONS} from '../src/data/hero-art-actions.js';
const arg=(n,d)=>process.argv.find(s=>s.startsWith('--'+n+'='))?.slice(n.length+3)||d;
const base=arg('base','http://127.0.0.1:8875'),out=arg('out','artifacts/mobile-roster');
await mkdir(out,{recursive:true});
const report={passed:false,scope:'Chrome touch emulation with full sprites; real VS warmup; no physical-device certification',scenes:[],errors:[]};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const pack=(ch,face)=>HERO_ART_ACTIONS[ch.id]?.parado?.[face]?.pack||ch.spriteFacingPacks?.[face]||ch.id;
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const p=await ctx.newPage();p.setDefaultTimeout(120000);
 p.on('pageerror',e=>report.errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))report.errors.push(r.status()+' '+r.url());});
 await p.goto(base+'/?touch=1');await p.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
 const scenes=[...HEROES.map((hero,index)=>({hero,index,foe:BOSSES[0]})),...BOSSES.map(foe=>({hero:HEROES[0],index:0,foe}))];
 for(const scene of scenes){
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(({index,foe})=>{const a=__app;Object.assign(a,{hero:index,foe:__roster.BOSSES.find(c=>c.id===foe),mode:'training',paused:false,systemPaused:false,sub:null});a.enterVs();},{index:scene.index,foe:scene.foe.id});
  await p.waitForFunction(()=>__app.screen==='fight'&&__app.st.phase==='fight'&&!__app.paused);
  const packs=[pack(scene.hero,'right'),pack(scene.foe,'left')];
  await p.waitForFunction(packs=>packs.every(id=>__spriteLoadStatus(id)?.parado==='decoded'),packs);
  await p.waitForFunction(()=>__stageStatus().ready);
  assert.ok(await p.locator('#mobile-hud').isVisible());
  assert.ok(await p.locator('#mobile-hud').textContent().then(t=>t.includes(scene.hero.name)&&t.includes(scene.foe.name)));
  const start=await p.evaluate(()=>{window.__rosterMatch=__app.st;return __app.st.frame;});
  await p.waitForFunction(frame=>__app.st===window.__rosterMatch&&__app.st.frame>frame,start,{timeout:5000,polling:'raf'});
  assert.ok(await p.evaluate(frame=>__app.st===window.__rosterMatch&&__app.st.frame>frame,start));
  const id=scene.hero.id+'-'+scene.foe.id;
  await p.screenshot({path:`${out}/${id}-portrait.png`});
  await p.setViewportSize({width:844,height:390});await p.waitForTimeout(100);
  assert.equal(await p.evaluate(()=>__app.paused||__app.systemPaused),false);
  await p.locator('#tpause').tap();await p.waitForFunction(()=>__app.paused);
  await p.locator('[data-action="pause-0"]').tap();await p.waitForFunction(()=>!__app.paused);
  await p.screenshot({path:`${out}/${id}-landscape.png`});
  report.scenes.push({hero:scene.hero.id,foe:scene.foe.id,packs,portrait:true,landscape:true,pauseResume:true});
  console.log('PASS roster',id);await writeFile(out+'/result.json',JSON.stringify(report,null,2));
 }
 assert.equal(report.scenes.length,HEROES.length+BOSSES.length);assert.deepEqual(report.errors,[]);report.passed=true;
}finally{await writeFile(out+'/result.json',JSON.stringify(report,null,2));await browser.close();}
console.log('PASS: eight heroes and seven bosses warm and render in portrait/landscape.');

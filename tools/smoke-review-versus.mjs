import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const output = 'qa/versus-dark-20261210'; await mkdir(output,{recursive:true});
const errors=[],checks=[]; let browser,server;
const click=(p,id)=>p.locator(`[data-action="${id}"]`).click();
try {
 server=spawn(process.execPath,['tools/dev-server.mjs','--port=8806'],{stdio:['ignore','pipe','pipe']});
 let logs='';server.stdout.on('data',d=>logs+=d);server.stderr.on('data',d=>logs+=d);
 for(let i=0;i<100&&!logs.includes('Servidor de desenvolvimento');i++) await new Promise(r=>setTimeout(r,50));
 assert.ok(logs.includes('Servidor de desenvolvimento'),logs);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 for(const mobile of [false,true]) {
  const context=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:810}});
  // Fresh storage: the complete roster must not depend on a campaign fixture.
  const p=await context.newPage();p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:8806'); await p.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
  await click(p,'versus');await p.waitForFunction(()=>__app.screen==='select');
  await p.waitForTimeout(300);
  assert.equal(await p.locator('[data-action^="pick-"]').count(),9);
  assert.equal(await p.locator('#accessible-menu').getAttribute('data-selection-theme'),'retro');
  const heroStyle=await p.locator('[data-action="pick-1"]').evaluate(el=>{
    const root=getComputedStyle(document.getElementById('accessible-menu')),s=getComputedStyle(el),r=el.getBoundingClientRect();
    return {background:root.backgroundColor,texture:root.backgroundImage,border:s.borderTopColor,tile:s.backgroundImage,w:r.width,h:r.height};
  });
  await p.screenshot({path:`${output}/${mobile?'mobile':'desktop'}-hero.png`});
  await click(p,'confirm-selection');await p.waitForFunction(()=>__app.screen==='selectFoe');
  assert.equal(await p.locator('#accessible-menu').getAttribute('data-selection-theme'),'retro');
  const rivalStyle=await p.locator('[data-action="pick-1"]').evaluate(el=>{
    const root=getComputedStyle(document.getElementById('accessible-menu')),s=getComputedStyle(el),r=el.getBoundingClientRect();
    return {background:root.backgroundColor,texture:root.backgroundImage,border:s.borderTopColor,tile:s.backgroundImage,w:r.width,h:r.height};
  });
  assert.deepEqual(heroStyle,rivalStyle,'both steps share theme and card metrics');
  assert.equal(await p.locator('[data-action^="pick-"]').count(),17);
  assert.equal(await p.evaluate(()=>localStorage.getItem('sn-historia')),null);
  assert.equal(await p.evaluate(()=>__app.foes.filter(ch=>ch?.boss).length),7);
  await p.waitForTimeout(500);
  const layout=await p.locator('#accessible-menu').evaluate(root=>({width:root.clientWidth,scroll:root.scrollWidth,buttons:[...root.querySelectorAll('[data-action^="pick-"]')].map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,visible:r.top>=0&&r.bottom<=innerHeight};})}));
  assert.ok(layout.scroll<=layout.width+1);
  assert.ok(layout.buttons.every(r=>r.visible),'all fighters visible');
  if(mobile) assert.ok(layout.buttons.every(r=>r.w>=44&&r.h>=44));
  await p.screenshot({path:`${output}/${mobile?'mobile':'desktop'}-roster.png`});
  assert.equal(await p.locator('[data-action^="pick-"][data-locked="true"]').count(),7);
  for(let i=9;i<16;i++) {
    await click(p,`pick-${i}`);await p.waitForTimeout(50);
    assert.equal(await p.locator('[data-action="confirm-selection"]').isDisabled(),true);
    assert.equal(await p.locator(`[data-action="pick-${i}"] img`).count(),0,'locked art must not reveal the boss');
    await p.keyboard.press('Enter'); await p.waitForTimeout(40);
    assert.equal(await p.evaluate(()=>__app.screen),'selectFoe');
  }
  await p.screenshot({path:`${output}/${mobile?'mobile':'desktop'}-boss.png`});
  await click(p,'pick-1');await click(p,'confirm-selection');await p.waitForFunction(()=>__app.screen==='selectStage');
  await p.evaluate(()=>{__app.preferences.reducedEffects=false;window.__mapTrace=[];const render=__app.onRender;__app.onRender=()=>{render?.();if(__app.screen==='selectStage'&&__app.stageRoll)window.__mapTrace.push({frame:__app.frame,index:__app.stageCur});};});
  await click(p,'stage-random');await click(p,'confirm-stage');
  await p.waitForFunction(()=>__app.screen==='vs');
  const roll=await p.evaluate(()=>({trace:__mapTrace,stage:__app.stageId,cur:__app.stageCur}));
  assert.equal(new Set(roll.trace.map(x=>x.index)).size,7);assert.ok(roll.trace.length>0);
  assert.ok(roll.trace.at(-1).frame-roll.trace[0].frame<48);
  checks.push({mobile,layout,roll});
  // A completed chapter reveals exactly its boss, never all seven.
  await p.evaluate(()=>localStorage.setItem('sn-historia',JSON.stringify({franco:1})));
  await p.reload();await p.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
  await click(p,'versus');await click(p,'confirm-selection');await p.waitForFunction(()=>__app.screen==='selectFoe');
  assert.equal(await p.locator('[data-action^="pick-"][data-locked="true"]').count(),6);
  await click(p,'pick-9');assert.equal(await p.locator('[data-action="confirm-selection"]').isDisabled(),false);
  await p.screenshot({path:`${output}/${mobile?'mobile':'desktop'}-first-boss-unlocked.png`});
  await click(p,'confirm-selection');await p.waitForFunction(()=>__app.screen==='selectStage');
  assert.equal(await p.evaluate(()=>__app.foe.id),'zanata');
  await context.close();
 }
 const context=await browser.newContext({viewport:{width:1440,height:810}});
 const p=await context.newPage();p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:8806');await p.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
 await p.evaluate(()=>{Object.assign(__app,{mode:'training',hero:4,foe:__roster.HEROES[0],stageId:'belem'});__app.enterVs();});
 await p.waitForFunction(()=>__app.vsReady&&__app.arenaWarm);
 await p.evaluate(()=>{cancelAnimationFrame(__app.raf);__app.startFight();__app.st.phase='fight';});
 for(const face of [-1,1]) {
  await p.evaluate(async face=>{
   const{startMove}=await import('/src/core/fighter.js');
   const f=__app.st.f[0],o=__app.st.f[1];f.x=face===1?650:1950;o.x=face===1?1900:700;f.face=face;o.face=-face;f.super=3000;f.state='idle';startMove(__app.st,f,'SA3');
   f.sf=62;__app.st.freeze=0;__app.cam=340;__app.render();
  },face);
  await p.waitForTimeout(800); await p.evaluate(()=>__app.render());
  await p.screenshot({path:`${output}/ryuchi-sa3-${face===1?'right':'left'}.png`});
 }
 await context.close();
 assert.deepEqual(errors,[]);await writeFile(`${output}/browser.json`,JSON.stringify({passed:true,checks,errors,physicalDevice:false},null,2));
 console.log(JSON.stringify({passed:true,checks:checks.map(c=>({mobile:c.mobile,allVisible:c.layout.buttons.every(b=>b.visible),mapsVisited:new Set(c.roll.trace.map(x=>x.index)).size,stage:c.roll.stage})),errors}));
} finally {await browser?.close();server?.kill();}

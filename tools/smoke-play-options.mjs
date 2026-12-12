// Real Chromium fullscreen + explicitly simulated install/iOS capabilities.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.PLAY_OPTIONS_BASE_URL||'http://127.0.0.1:8796';
const out=process.env.PLAY_OPTIONS_ARTIFACT_DIR||'artifacts/play-options';
await mkdir(out,{recursive:true});
let server,browser;const errors=[],checks=[];
const check=message=>{checks.push(message);console.log(message);};
try{
 if(!process.env.PLAY_OPTIONS_BASE_URL){
  server=spawn(process.execPath,['tools/dev-server.mjs','--port=8796'],{stdio:['ignore','pipe','pipe']});let log='';
  server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
  for(let i=0;i<200&&!log.includes('Servidor de desenvolvimento');i++)await new Promise(r=>setTimeout(r,50));
  assert.ok(log.includes('Servidor de desenvolvimento'),log);
 }
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 async function page(options={},init){
  const android='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,userAgent:options.isMobile===false?undefined:android,...options});
  if(init)await ctx.addInitScript(init);
  const p=await ctx.newPage();p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+(base.includes('?')?'&':'?')+'sprites=off&stage=off');
  await p.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));return p;
 }
 const p=await page();
 const manifestURL=await p.locator('link[rel=manifest]').evaluate(el=>el.href);
 const response=await p.request.get(manifestURL);assert.equal(response.status(),200);
 const manifest=await response.json();assert.equal(manifest.display,'standalone');
 const launch=new URL(manifest.start_url,manifestURL);assert.equal((await p.request.get(launch.href)).status(),200);
 for(const icon of manifest.icons)assert.equal((await p.request.get(new URL(icon.src,manifestURL).href)).status(),200);
 assert.equal((await p.request.get(await p.locator('link[rel=apple-touch-icon]').evaluate(el=>el.href))).status(),200);
 check('manifest, start URL, scope and home-screen icons reachable');
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:844,height:390}]){
  await p.setViewportSize(viewport);
  for(const id of ['fullscreen','install-game']){const r=await p.locator('#'+id).boundingBox();assert.ok(r&&r.width>=44&&r.height>=44&&r.x>=0&&r.y>=0&&r.x+r.width<=viewport.width+1&&r.y+r.height<=viewport.height+1,JSON.stringify({id,r,viewport}));}
 }
 await p.setViewportSize({width:390,height:844});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await p.screenshot({path:out+'/portrait-title.png'});await p.locator('#fullscreen').tap();
 console.log('Fullscreen result',await p.evaluate(()=>({active:!!document.fullscreenElement,enabled:document.fullscreenEnabled,guide:document.querySelector('#install-guide').open,text:document.querySelector('#install-message').textContent})));
 await p.waitForFunction(()=>!!document.fullscreenElement||document.querySelector('#install-guide').open);
 if(await p.evaluate(()=>!!document.fullscreenElement)){
  assert.equal(await p.locator('#fullscreen').getAttribute('aria-pressed'),'true');
  await p.locator('#fullscreen').tap();await p.waitForFunction(()=>!document.fullscreenElement);check('real Chromium fullscreen enter/exit and responsive targets');
 }else{await p.locator('#close-install').tap();check('real Chromium fullscreen request falls back honestly when host rejects it');}
 await p.locator('#install-game').tap();await p.locator('#install-guide').waitFor({state:'visible'});
 const frame=await p.evaluate(()=>__app.frame);await p.keyboard.press('ArrowDown');await p.waitForTimeout(150);
 assert.equal(await p.evaluate(()=>__app.frame),frame,'game navigation is blocked behind modal');assert.equal(await p.evaluate(()=>__app.screen),'title');
 await p.locator('#close-install').tap();await p.waitForFunction(n=>__app.frame>n,frame);
 // beforeinstallprompt is unavailable in automation; model only the browser event.
 await p.evaluate(()=>{window.promptCalls=0;const event=new Event('beforeinstallprompt',{cancelable:true});event.prompt=()=>{window.promptCalls++;return Promise.resolve();};event.userChoice=Promise.resolve({outcome:'dismissed'});dispatchEvent(event);});
 await p.locator('#install-game').tap();await p.waitForFunction(()=>promptCalls===1&&!__app.uiBlocked);
 assert.equal(await p.locator('#install-guide').isVisible(),false);
 await p.locator('#install-game').tap();assert.equal(await p.locator('#install-guide').isVisible(),true,'a consumed install event is not reused');await p.locator('#close-install').tap();
 await p.evaluate(()=>dispatchEvent(new Event('appinstalled')));assert.equal(await p.locator('#install-game').isVisible(),false);check('manual guide, modal input isolation, dismiss and installation events');
 const simulated=await page({isMobile:false,hasTouch:false,viewport:{width:1280,height:720}},()=>{
  let active=null;Object.defineProperty(document,'fullscreenElement',{get:()=>active});Object.defineProperty(document,'fullscreenEnabled',{value:true});
  Element.prototype.requestFullscreen=function(){active=this;document.dispatchEvent(new Event('fullscreenchange'));return Promise.resolve();};
  document.exitFullscreen=()=>{active=null;document.dispatchEvent(new Event('fullscreenchange'));return Promise.resolve();};
 });
 assert.equal(await simulated.locator('#install-game').isVisible(),false);
 await simulated.evaluate(()=>dispatchEvent(new Event('beforeinstallprompt',{cancelable:true})));
 assert.equal(await simulated.locator('#install-game').isVisible(),false);
 const corner=await simulated.locator('#fullscreen').boundingBox();
 assert.ok(corner.width<=42&&corner.x>1220&&corner.y>660,'desktop fullscreen is a compact corner icon');
 await simulated.locator('#fullscreen').focus();await simulated.keyboard.press('Enter');await simulated.waitForFunction(()=>!!document.fullscreenElement);assert.equal(await simulated.locator('#fullscreen').getAttribute('aria-pressed'),'true');
 await simulated.keyboard.press('Enter');await simulated.waitForFunction(()=>!document.fullscreenElement);assert.equal(await simulated.locator('#fullscreen').getAttribute('aria-pressed'),'false');
 check('desktop compact corner icon, keyboard activation and no install button');
 const ios=await page({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'},()=>{Object.defineProperty(Element.prototype,'requestFullscreen',{value:undefined});});
 assert.equal(await ios.locator('#fullscreen').isVisible(),false);
 await ios.locator('#install-game').tap();await ios.locator('#install-guide').waitFor({state:'visible'});assert.match(await ios.locator('#install-guide').innerText(),/Compartilhar[\s\S]*Adicionar à Tela de Início[\s\S]*App da Web/);
 await ios.screenshot({path:out+'/iphone-guide.png'});await ios.locator('#close-install').tap();
 const tap=id=>ios.locator('[data-action="'+id+'"]').tap();
 await tap('training');await tap('pick-0');await tap('confirm-selection');await tap('pick-1');await tap('confirm-selection');await tap('stage-belem');await tap('confirm-stage');
 await ios.waitForFunction(()=>__app.screen==='fight'&&__app.st.phase==='fight');assert.equal(await ios.locator('#play-options').isVisible(),false);
 await ios.locator('#tpause').tap();await ios.waitForFunction(()=>__app.paused);await ios.locator('#install-game').tap();
 const frozen=await ios.evaluate(()=>__app.st.frame);await ios.keyboard.press('Escape');await ios.waitForTimeout(150);assert.equal(await ios.evaluate(()=>__app.st.frame),frozen);assert.equal(await ios.evaluate(()=>__app.paused),true);
 await ios.screenshot({path:out+'/portrait-pause.png'});await tap('pause-0');await ios.waitForFunction(()=>!__app.paused);check('simulated iPhone fallback and fight pause/close/resume');
 const standalone=await page({},()=>Object.defineProperty(navigator,'standalone',{value:true}));assert.equal(await standalone.locator('#install-game').isVisible(),false);
 const rejected=await page({},()=>{Element.prototype.requestFullscreen=()=>Promise.reject(new Error('Denied'));});await rejected.locator('#fullscreen').tap();await rejected.locator('#install-guide').waitFor({state:'visible'});assert.match(await rejected.locator('#install-message').innerText(),/não permitiu/);
 assert.deepEqual(errors,[]);await writeFile(out+'/result.json',JSON.stringify({passed:true,scope:'Chromium touch emulation; iOS capability and installation events simulated',checks,errors},null,2));console.log(JSON.stringify({passed:true,checks}));
}finally{await browser?.close();server?.kill('SIGTERM');}

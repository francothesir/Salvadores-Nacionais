import test from 'node:test';
import assert from 'node:assert/strict';
import {registerSprites,prepareSprites,fighterSpriteReadiness,spriteReadiness,hasSpriteStrip,decodedSpriteNames,spriteLoadingDiagnostics} from '../../src/render/sprites.js';
const flush=async()=>{for(let i=0;i<50;i++)await Promise.resolve();};
const options={lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,warmRest:false};
function fixture(t,mode){
 const prior={Image:globalThis.Image,fetch:globalThis.fetch};const requests=[],images=[];
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
 globalThis.Image=class{naturalWidth=7680;naturalHeight=768;set src(url){this.url=url;if(!url)return;requests.push(url);images.push(this);const state=mode(url);if(state!=='hold')queueMicrotask(()=>state==='error'?this.onerror():this.onload());}};
 t.after(async()=>{await prepareSprites([]);Object.assign(globalThis,prior);});return{requests,images};
}
test('versus readiness requires the correct face native idle or its own decoded preview',async t=>{
 const images=fixture(t,url=>url==='right-preview'?'ready':'hold');
 for(const face of ['right','left'])await registerSprites('readiness-'+face,{parado:face+'-native'},{...options,posters:{parado:face+'-preview'}});
 const preparing=prepareSprites(['readiness-right','readiness-left'],['parado']);await flush();
 const ch={id:'readiness-hero',spriteFacingPacks:{right:'readiness-right',left:'readiness-left'}};
 const right=fighterSpriteReadiness(ch,1),left=fighterSpriteReadiness(ch,-1);
 assert.equal(right.ready,true);assert.equal(right.degraded,true);assert.equal(right.packs[0].preview,true);
 assert.equal(left.ready,false,'other direction cannot stand in for an undecoded face');assert.equal(left.pending,true);
 assert.equal(spriteReadiness(['unregistered']).ready,false);
 images.images.find(img=>img.url==='left-preview').onload();await flush();assert.equal(fighterSpriteReadiness(ch,-1).ready,true);
 await prepareSprites([]);await preparing;assert.equal(fighterSpriteReadiness(ch,1).ready,false,'cancelled selection releases its old preview');
});
test('persistent image failures stop after bounded retries; explicit retry recovers a real sprite',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let healthy=false;
 const images=fixture(t,()=>healthy?'ready':'error');const id='failure-recovery';
 await registerSprites(id,{parado:'broken-native'},{...options,posters:{parado:'broken-preview'}});
 const preparing=prepareSprites([id],['parado']);await flush();t.mock.timers.tick(250);await flush();t.mock.timers.tick(1000);await preparing;
 assert.equal(images.requests.filter(s=>s==='broken-native').length,3);assert.equal(images.requests.filter(s=>s==='broken-preview').length,3);
 const failed=spriteReadiness([id]);assert.equal(failed.ready,false);assert.equal(failed.failed,true);assert.ok(failed.packs[0].errors.some(e=>e.attempts===3));
 for(let i=0;i<10;i++)assert.equal(hasSpriteStrip(id,'parado'),false);await flush();assert.equal(images.requests.length,6,'render does not restart a failed request forever');
 healthy=true;await prepareSprites([id],['parado'],{retry:true});assert.equal(fighterSpriteReadiness({id},1).ready,true);assert.deepEqual(decodedSpriteNames(id),['parado']);
});
test('an explicit native retry retains a valid preview and rejects stale completion',async t=>{
 const images=fixture(t,url=>url==='kept-preview'?'ready':'hold');const id='retry-keeps-preview';
 await registerSprites(id,{parado:'retry-native'},{...options,posters:{parado:'kept-preview'}});
 const old=prepareSprites([id],['parado']);await flush();const stale=images.images.find(i=>i.url==='retry-native').onload;
 const retry=prepareSprites([id],['parado'],{retry:true});await flush();stale();await flush();
 assert.deepEqual(decodedSpriteNames(id),[]);assert.equal(spriteReadiness([id]).ready,true);assert.equal(spriteReadiness([id]).degraded,true);
 assert.equal(images.requests.filter(s=>s==='kept-preview').length,1,'retry preserves already decoded same-action preview');
 const native=images.images.filter(i=>i.url==='retry-native').at(-1);native.onload();await Promise.all([old,retry]);assert.deepEqual(decodedSpriteNames(id),['parado']);
 assert.ok(spriteLoadingDiagnostics().transport.maxConcurrent<=6);
});

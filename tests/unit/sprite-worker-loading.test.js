import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeStripOffThread,disableSpriteWorker,resetSpriteWorker,spriteWorkerStatus} from '../../src/render/sprite-worker.js';
import {registerSprites,prepareSprites,spriteReadiness} from '../../src/render/sprites.js';
const flush=async()=>{for(let i=0;i<40;i++)await Promise.resolve();};
function install(t){
 const prior={Image:globalThis.Image,Worker:globalThis.Worker,OffscreenCanvas:globalThis.OffscreenCanvas,createImageBitmap:globalThis.createImageBitmap,document:globalThis.document,fetch:globalThis.fetch};
 const workers=[];
 globalThis.Worker=class{messages=[];terminated=false;constructor(){workers.push(this);}postMessage(message){this.messages.push(message);}terminate(){this.terminated=true;}complete(i=0){const message=this.messages[i],bitmap={closed:false,close(){this.closed=true;}};this.onmessage({data:{id:message.id,bitmap,w:7680,h:768}});return bitmap;}};
 globalThis.OffscreenCanvas=class{};globalThis.createImageBitmap=async()=>({});globalThis.document={baseURI:'https://example.test/Salvadores-Nacionais/'};
 globalThis.fetch=async()=>({ok:true,blob:async()=>new Blob(['rgba-unchanged']),arrayBuffer:async()=>new ArrayBuffer(0)});
 resetSpriteWorker();t.after(async()=>{await prepareSprites([]);disableSpriteWorker();resetSpriteWorker();Object.assign(globalThis,prior);});return workers;
}
test('worker transport uses project prefix and limits active decodes to two',async t=>{
 const workers=install(t);
 const jobs=[0,1,2,3].map(i=>decodeStripOffThread('assets/hero-'+i+'.webp'));
 await flush();const worker=workers[0];assert.equal(worker.messages.length,2);assert.equal(spriteWorkerStatus().queued,2);
 assert.equal(worker.messages[0].url,'https://example.test/Salvadores-Nacionais/assets/hero-0.webp');assert.equal(await worker.messages[0].blob.text(),'rgba-unchanged');
 worker.complete(0);await flush();assert.equal(worker.messages.length,3);
 worker.complete(1);await flush();assert.equal(worker.messages.length,4);worker.complete(2);worker.complete(3);await Promise.all(jobs);assert.equal(spriteWorkerStatus().pending,0);
});
test('stalled worker rejects active and queued jobs, terminates, and can explicitly recover',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const workers=install(t);
 const rejected=[0,1,2].map(i=>assert.rejects(decodeStripOffThread('stalled-'+i,{timeoutMs:50}),{code:'worker-timeout'}));
 await flush();assert.equal(spriteWorkerStatus().pending,2);t.mock.timers.tick(50);await Promise.all(rejected);
 assert.equal(workers[0].terminated,true);assert.equal(spriteWorkerStatus().pending,0);assert.equal(spriteWorkerStatus().queued,0);assert.equal(spriteWorkerStatus().lastError.code,'worker-timeout');
 resetSpriteWorker();const retry=decodeStripOffThread('healthy',{timeoutMs:50});await flush();assert.equal(workers.length,2);workers[1].complete();await retry;
});
test('cancelled active decode retains its slot and closes the late bitmap',async t=>{
 const workers=install(t),controller=new AbortController();
 const rejected=assert.rejects(decodeStripOffThread('cancelled',{signal:controller.signal}),{code:'aborted'});
 const other=decodeStripOffThread('other');const queued=decodeStripOffThread('queued');await flush();controller.abort();await rejected;
 assert.equal(spriteWorkerStatus().pending,2);assert.equal(workers[0].messages.length,2);
 const bitmap=workers[0].complete(0);await flush();assert.equal(bitmap.closed,true);assert.equal(workers[0].messages.length,3);
 workers[0].complete(1);workers[0].complete(2);await Promise.all([other,queued]);
});
test('a worker crash rejects queued work without leaving pending promises',async t=>{
 const workers=install(t);const rejected=[0,1,2,3].map(i=>assert.rejects(decodeStripOffThread('crash-'+i),{code:'worker-error'}));
 await flush();workers[0].onerror();await Promise.all(rejected);assert.equal(spriteWorkerStatus().pending,0);assert.equal(spriteWorkerStatus().queued,0);
});

test('a stalled worker falls back to a decoded main-thread body without declaring a placeholder ready',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});install(t);
 globalThis.Image=class{naturalWidth=7680;naturalHeight=768;set src(url){if(url)queueMicrotask(()=>this.onload());}};
 await registerSprites('worker-fallback',{parado:'body.webp'},{lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,warmRest:false});
 const preparing=prepareSprites(['worker-fallback'],['parado']);await flush();assert.equal(spriteReadiness(['worker-fallback']).ready,false);
 t.mock.timers.tick(8000);await flush();await preparing;
 const summary=spriteReadiness(['worker-fallback']);assert.equal(summary.ready,true);assert.equal(summary.packs[0].native,true);assert.ok(summary.packs[0].errors.some(e=>e.code==='worker-timeout'));
});

test('a warm fetch promoted before completion enters the decoder as essential without cloning its priority callback',async t=>{
 const workers=install(t);let finishFetch,priority='background';
 globalThis.fetch=async url=>{if(url.endsWith('/promoted'))await new Promise(resolve=>finishFetch=resolve);return {ok:true,blob:async()=>new Blob(['unchanged']),arrayBuffer:async()=>new ArrayBuffer(0)};};
 const first=decodeStripOffThread('first'),second=decodeStripOffThread('second');await flush();
 const promoted=decodeStripOffThread('promoted',{priority,getPriority:()=>priority});
 const background=decodeStripOffThread('background',{priority:'background'});await flush();
 priority='essential';finishFetch();await flush();workers[0].complete(0);await flush();
 assert.ok(workers[0].messages[2].url.endsWith('/promoted'));assert.equal('getPriority' in workers[0].messages[2],false,'callbacks never enter worker structured-clone payload');
 workers[0].complete(1);await flush();workers[0].complete(2);workers[0].complete(3);await Promise.all([first,second,promoted,background]);
});

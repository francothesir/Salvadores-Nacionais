import test from 'node:test';
import assert from 'node:assert/strict';
import {createAssetLoader} from '../../src/render/asset-loading.js';
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
const response=(status=200,extra={})=>({ok:status===200,status,arrayBuffer:async()=>new Uint8Array([7,11]).buffer,blob:async()=>new Blob(['intact']),...extra});
const policy={attempts:3,timeoutMs:100,backoffMs:[10,20]};

test('503 then 200 retries with backoff and retains exact payload and diagnostics',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let calls=0;
 const loader=createAssetLoader({fetchImpl:async()=>response(++calls===1?503:200)});
 const pending=loader.fetchBytes('hero.webp',policy);await flush();assert.equal(calls,1);
 t.mock.timers.tick(9);await flush();assert.equal(calls,1);
 t.mock.timers.tick(1);await flush();assert.deepEqual([...new Uint8Array(await pending)],[7,11]);assert.equal(calls,2);
 assert.equal(loader.status().history.find(e=>e.event==='retry').status,503);
});
test('Retry-After is respected but total deadline still bounds the wait',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let calls=0;
 const loader=createAssetLoader({fetchImpl:async()=>{calls++;return response(503,{headers:{get:()=> '10'}});}});
 const pending=loader.fetchBytes('busy.webp',{...policy,totalTimeoutMs:500});
 const rejected=assert.rejects(pending,{code:'total-timeout'});await flush();
 t.mock.timers.tick(499);await flush();assert.equal(calls,1);
 t.mock.timers.tick(1);await rejected;assert.equal(calls,1);
});
test('Retry-After permits recovery after the requested interval',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let calls=0;
 const loader=createAssetLoader({fetchImpl:async()=>++calls===1?response(429,{headers:{get:()=>'.05'}}):response()});
 const pending=loader.fetchBlob('rate.webp',policy);await flush();
 t.mock.timers.tick(49);await flush();assert.equal(calls,1);
 t.mock.timers.tick(1);await flush();assert.equal(await (await pending).text(),'intact');
});
test('persistent 503 stops after three attempts, while 404 is not retried',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let calls=0;
 const loader=createAssetLoader({fetchImpl:async()=>{calls++;return response(503);}});
 const rejected=assert.rejects(loader.fetchBytes('down.webp',policy),{code:'http',status:503,attempts:3});
 await flush();t.mock.timers.tick(10);await flush();t.mock.timers.tick(20);await rejected;assert.equal(calls,3);
 const missing=createAssetLoader({fetchImpl:async()=>response(404)});await assert.rejects(missing.fetchBytes('missing.webp',policy),{status:404,attempts:1});
});
test('network rejection recovers; stalled fetch and stalled body release their slots at deadline',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let calls=0;
 const network=createAssetLoader({fetchImpl:async()=>{if(++calls===1)throw Error('offline');return response();}});
 const recovery=network.fetchBytes('network.webp',policy);await flush();t.mock.timers.tick(10);await flush();await recovery;
 for(const fetchImpl of [()=>new Promise(()=>{}),async()=>response(200,{arrayBuffer:()=>new Promise(()=>{})})]){
  const loader=createAssetLoader({maxConcurrent:1,fetchImpl});
  const rejected=assert.rejects(loader.fetchBytes('stalled.webp',{...policy,attempts:1}),{code:'timeout'});
  await flush();assert.equal(loader.status().active,1);t.mock.timers.tick(100);await rejected;await flush();assert.equal(loader.status().active,0);
 }
});
test('background stalls cannot occupy the two reserved fighter slots and queued work expires',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const started=[];const controller=new AbortController();
 const loader=createAssetLoader({fetchImpl:url=>{started.push(url);return url.startsWith('bg')?new Promise(()=>{}):Promise.resolve(response());}});
 const background=Array.from({length:30},(_,i)=>loader.fetchBytes('bg'+i,{...policy,priority:'background',signal:controller.signal,totalTimeoutMs:1000}).catch(e=>e));
 const fighters=Promise.all(['left-preview','right-preview'].map(url=>loader.fetchBytes(url,policy)));
 await fighters;assert.equal(started.filter(s=>s.startsWith('bg')).length,4);assert.ok(started.includes('right-preview'));
 assert.ok(loader.status().active<=6);controller.abort();await Promise.all(background);await flush();assert.equal(loader.status().active,0);assert.equal(loader.status().queued,0);
});
test('total deadline includes the time waiting for a network slot',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const controller=new AbortController();let calls=0;
 const loader=createAssetLoader({maxConcurrent:1,fetchImpl:()=>{calls++;return new Promise(()=>{});}});
 const blocker=loader.fetchBytes('first',{...policy,signal:controller.signal}).catch(e=>e);
 const rejected=assert.rejects(loader.fetchBytes('queued',{...policy,totalTimeoutMs:20}),{code:'total-timeout'});
 await flush();t.mock.timers.tick(20);await rejected;assert.equal(calls,1);controller.abort();await blocker;
});
test('image decode is awaited exactly once even when onload fires first',async()=>{
 let finish,callback=0,decodes=0;
 const image={set src(url){queueMicrotask(()=>this.onload());},decode(){decodes++;return new Promise(resolve=>finish=resolve);}};
 const loader=createAssetLoader({imageFactory:()=>image});let done=false;
 const pending=loader.loadImage('decoded.webp',{onLoad:()=>callback++}).then(()=>done=true);await flush();assert.equal(done,false);assert.equal(callback,0);
 finish();await pending;assert.equal(decodes,1);assert.equal(callback,1);
});
test('decode-only images and onload-only compatibility images both become drawable',async()=>{
 for(const image of [{set src(url){},decode:async()=>{}},{set src(url){queueMicrotask(()=>this.onload());}}]){
  let painted=false;const loader=createAssetLoader({imageFactory:()=>image});assert.equal(await loader.loadImage('ready.webp',{onLoad:()=>painted=true}),image);assert.equal(painted,true);
 }
});
test('stalled image decode is cancelled and late success cannot call onLoad',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let finish,painted=0;
 const image={set src(url){},decode:()=>new Promise(resolve=>finish=resolve)};
 const loader=createAssetLoader({imageFactory:()=>image});const rejected=assert.rejects(loader.loadImage('late.webp',{...policy,attempts:1,onLoad:()=>painted++}),{code:'timeout'});
 t.mock.timers.tick(100);await rejected;finish();await flush();assert.equal(painted,0);assert.equal(loader.status().active,0);
});
test('decode errors retry finitely and a later explicit call can recover',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let healthy=false,calls=0;
 const loader=createAssetLoader({imageFactory:()=>({set src(url){},decode:()=>{calls++;return healthy?Promise.resolve():Promise.reject(Error('bad decoder'));}})});
 const rejected=assert.rejects(loader.loadImage('retry.webp',policy),{code:'image-error',attempts:3});await flush();t.mock.timers.tick(10);await flush();t.mock.timers.tick(20);await rejected;assert.equal(calls,3);
 healthy=true;await loader.loadImage('retry.webp',policy);assert.equal(calls,4);
});

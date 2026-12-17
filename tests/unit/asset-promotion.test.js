import test from 'node:test';
import assert from 'node:assert/strict';
import {createAssetLoader} from '../../src/render/asset-loading.js';

const flush=async()=>{for(let i=0;i<40;i++)await Promise.resolve();};
const response=()=>({ok:true,arrayBuffer:async()=>new Uint8Array([7,11]).buffer});
function install(t,base){
  const priorURL=globalThis.URL,priorDocument=globalThis.document;let parses=0;
  globalThis.URL=class extends priorURL{constructor(...args){super(...args);parses++;}};
  globalThis.document={baseURI:base};
  const controller=new AbortController(),started=[];let finishBlock;
  const loader=createAssetLoader({maxConcurrent:1,fetchImpl:(url,{signal})=>{
    started.push(url);
    if(url!=='block')return Promise.resolve(response());
    return new Promise((resolve,reject)=>{finishBlock=()=>resolve(response());signal.addEventListener('abort',()=>reject(signal.reason),{once:true});});
  }});
  const policy={priority:'background',attempts:1,signal:controller.signal};
  const pending=[];
  const enqueue=(url,extra={})=>{const task=loader.fetchBytes(url,{...policy,...extra});pending.push(task.catch(error=>error));return task;};
  enqueue('block');
  t.after(async()=>{controller.abort();await Promise.all(pending);await flush();globalThis.URL=priorURL;globalThis.document=priorDocument;});
  return {loader,started,enqueue,finish:()=>finishBlock(),parses:()=>parses,reset:()=>{parses=0;}};
}

test('repeated promotion parses only the target and preserves queued priority/cancellation',async t=>{
  const qa=install(t,'https://example.test/Salvadores-Nacionais/');
  for(let i=0;i<128;i++)qa.enqueue(`sprites/hero-${i}.webp`);
  const cancelled=new AbortController();
  const rejected=assert.rejects(qa.enqueue('sprites/cancelled.webp',{signal:cancelled.signal}),{code:'aborted'});
  await flush();cancelled.abort();await rejected;
  assert.equal(qa.loader.status().queued,128);
  qa.reset();
  for(let i=0;i<20;i++)qa.loader.promote('https://example.test/Salvadores-Nacionais/sprites/hero-127.webp');
  assert.equal(qa.parses(),20,'URL parsing must not scale with queue length on each frame');
  qa.finish();await flush();
  assert.equal(qa.started[1],'sprites/hero-127.webp');
  assert.equal(qa.started.includes('sprites/cancelled.webp'),false);
});

test('document base changes refresh each queued key once and retain relative URL equivalence',async t=>{
  const qa=install(t,'https://example.test/old/');
  qa.enqueue('sprites/other.webp');qa.enqueue('./sprites/../sprites/target.webp');await flush();
  globalThis.document.baseURI='https://example.test/new/';qa.reset();
  qa.loader.promote('https://example.test/new/sprites/target.webp');
  assert.equal(qa.parses(),3,'one target and two keys are refreshed when base changes');
  qa.loader.promote('https://example.test/new/sprites/target.webp');
  assert.equal(qa.parses(),4,'same-base promotions reuse the refreshed queue keys');
  qa.finish();await flush();
  assert.equal(qa.started[1],'./sprites/../sprites/target.webp','fetch input itself remains unchanged');
});

test('the decoder can promote an already canonical target without reparsing it',async t=>{
  const qa=install(t,'https://example.test/game/');
  qa.enqueue('other.webp');qa.enqueue('target.webp');await flush();qa.reset();
  qa.loader.promote('https://example.test/game/target.webp',{normalized:true});
  assert.equal(qa.parses(),0);qa.finish();await flush();assert.equal(qa.started[1],'target.webp');
});

test('data URL promotion retains URL canonicalization and original transport input',async t=>{
  const qa=install(t,'https://example.test/game/'),data='data:image/png;base64,AA==\n';
  qa.enqueue('other.webp');qa.enqueue(data);await flush();qa.reset();
  qa.loader.promote(data);assert.equal(qa.parses(),1);
  qa.finish();await flush();assert.equal(qa.started[1],data);
});

test('the latest visible pose overtakes stale essential work without changing ordinary FIFO',async t=>{
 const qa=install(t,'https://example.test/game/');
 qa.enqueue('old-essential.webp',{priority:'essential'});
 qa.enqueue('previous-pose.webp');qa.enqueue('current-pose.webp');
 qa.loader.promote('previous-pose.webp',{urgent:true});
 qa.loader.promote('current-pose.webp',{urgent:true});
 qa.finish();await flush();
 assert.deepEqual(qa.started.slice(1),['current-pose.webp','previous-pose.webp','old-essential.webp']);
});

test('ordinary essential promotion retains FIFO and cancellation still removes a visible pose',async t=>{
 const qa=install(t,'https://example.test/game/'),cancel=new AbortController();
 qa.enqueue('essential.webp',{priority:'essential'});qa.enqueue('warm.webp');
 const rejected=assert.rejects(qa.enqueue('cancel-visible.webp',{signal:cancel.signal}),{code:'aborted'});
 qa.loader.promote('cancel-visible.webp',{urgent:true});cancel.abort();await rejected;
 qa.loader.promote('warm.webp');qa.finish();await flush();
 assert.deepEqual(qa.started.slice(1),['essential.webp','warm.webp']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {decodePersistentBitmap} from '../../src/render/persistent-image.js';

test('bitmap decoding preserves the provided options and native alpha-bearing result',async t=>{
 const old=globalThis.createImageBitmap;t.after(()=>globalThis.createImageBitmap=old);
 const bitmap={width:64,height:32},blob={};let seen;
 globalThis.createImageBitmap=async(...args)=>{seen=args;return bitmap;};
 assert.equal(await decodePersistentBitmap(blob,{premultiplyAlpha:'none'},{timeoutMs:100}),bitmap);
 assert.deepEqual(seen,[blob,{premultiplyAlpha:'none'}]);
});
test('a stalled bitmap cannot hold readiness forever and its late result is closed',async t=>{
 const old=globalThis.createImageBitmap;t.after(()=>globalThis.createImageBitmap=old);
 let complete,closed=0;globalThis.createImageBitmap=()=>new Promise(resolve=>complete=resolve);
 await assert.rejects(decodePersistentBitmap({},undefined,{timeoutMs:10}),/timed out/);
 complete({width:64,height:64,close(){closed++;}});await Promise.resolve();await Promise.resolve();assert.equal(closed,1);
});
test('cancelled bitmap work rejects immediately and closes any late image',async t=>{
 const old=globalThis.createImageBitmap;t.after(()=>globalThis.createImageBitmap=old);
 let complete,closed=0;globalThis.createImageBitmap=()=>new Promise(resolve=>complete=resolve);
 const controller=new AbortController(),job=decodePersistentBitmap({},undefined,{signal:controller.signal});
 await Promise.resolve();controller.abort();await assert.rejects(job,{name:'AbortError'});
 complete({width:32,height:32,close(){closed++;}});await Promise.resolve();await Promise.resolve();assert.equal(closed,1);
});
test('empty decoded images are rejected and released',async t=>{
 const old=globalThis.createImageBitmap;t.after(()=>globalThis.createImageBitmap=old);
 let closed=false;globalThis.createImageBitmap=async()=>({width:0,height:0,close(){closed=true;}});
 await assert.rejects(decodePersistentBitmap({}),/Empty/);assert.equal(closed,true);
});

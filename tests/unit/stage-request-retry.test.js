import test from 'node:test';
import assert from 'node:assert/strict';
import {registerStageArt,requestStageArt,stageArtStatus,drawStageArt} from '../../src/render/stage-packs.js';
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
const pack=url=>({layers:[{asset:'sky',factor:0}],essential:['sky'],assets:{sky:{url}},objects:[],foreground:[]});
function images(t){
 const old=globalThis.Image,pending=new Map();t.after(()=>globalThis.Image=old);
 globalThis.Image=class{width=1920;height=1080;set src(url){this.url=url;}decode(){return new Promise((resolve,reject)=>pending.set(this.url,{resolve,reject}));}};
 return pending;
}
test('an explicit arena retry deduplicates pending work and a completed arena stays cached',async t=>{
 const pending=images(t);registerStageArt({'retry-stage':pack('retry-stage-sky')});
 const first=requestStageArt('retry-stage');assert.equal(requestStageArt('retry-stage',{retry:true}),first);
 await flush();pending.get('retry-stage-sky').resolve();await first;
 assert.equal(stageArtStatus('retry-stage').ready,true);assert.equal(requestStageArt('retry-stage',{retry:true}),first);
});
test('an obsolete arena request cannot replace the newly registered painting',async t=>{
 const pending=images(t);registerStageArt({'swap-stage':pack('old-sky')});const old=requestStageArt('swap-stage');await flush();
 registerStageArt({'swap-stage':pack('new-sky')});const current=requestStageArt('swap-stage');await flush();
 pending.get('new-sky').resolve();await current;pending.get('old-sky').resolve();await old;
 const seen=[],c={globalAlpha:1,save(){},restore(){},drawImage(img){seen.push(img.url);}};
 assert.equal(drawStageArt(c,'swap-stage',0),true);assert.deepEqual(seen,['new-sky']);
});
test('failed arena preparation can recover after an explicit retry without per-frame request loops',async t=>{
 const old=globalThis.Image;t.after(()=>globalThis.Image=old);let fail=true,loads=0;
 globalThis.Image=class{width=1920;height=1080;set src(url){this.url=url;loads++;}decode(){return fail?Promise.reject(Error('temporary image failure')):Promise.resolve();}};
 registerStageArt({'recover-stage':pack('recover-sky')});const first=requestStageArt('recover-stage');await first;
 assert.equal(stageArtStatus('recover-stage').ready,false);const afterFailure=loads;
 assert.equal(requestStageArt('recover-stage'),first);assert.equal(loads,afterFailure);
 fail=false;const retry=requestStageArt('recover-stage',{retry:true});assert.notEqual(retry,first);await retry;
 assert.equal(stageArtStatus('recover-stage').ready,true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
const flush=async()=>{for(let n=0;n<40;n++)await Promise.resolve();};
let modules=0;
async function setup(t){
 const saved={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,localStorage:globalThis.localStorage};
 const events=new Map(),requests=[],sources=[],active=new Set();let failures=new Set();
 const param=()=>({value:0,setTargetAtTime(v){this.value=v;}}),node=()=>({gain:param(),connect(x){return x;},disconnect(){}});
 class AudioContext {
  state='running';currentTime=10;destination={};
  createGain(){return node();}
  createDynamicsCompressor(){return{...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()};}
  createBufferSource(){const s={...node(),start(){sources.push(this);active.add(this);},stop(){active.delete(this);}};return s;}
  async decodeAudioData(bytes){return{duration:.25,id:new Uint8Array(bytes)[0]};}
 }
 globalThis.window={AudioContext,addEventListener(name,fn){events.set(name,fn);}};
 globalThis.document={hidden:false,addEventListener(){}};globalThis.localStorage={getItem(){return null;}};
 globalThis.fetch=async url=>{requests.push(url);return{ok:!failures.has(url),status:503,arrayBuffer:async()=>new Uint8Array([url.includes('loop')?2:1]).buffer};};
 t.after(()=>Object.assign(globalThis,saved));
 const audio=await import('../../src/ui/audio.js?recovery='+ ++modules);
 const pack=id=>({assets:{'trilha-intro':{kind:'audio',url:id+'-intro'},'trilha-loop':{kind:'audio',url:id+'-loop'},ambiente:{kind:'audio',url:id+'-bed'}}});
 return{audio,requests,sources,active,pack,fail(...urls){failures=new Set(urls);},async gesture(){events.get('pointerdown')();await flush();}};
}
test('failed stage loads retry on unmute, not on every combat gesture, and healthy cache remains reusable',async t=>{
 const s=await setup(t),a=s.audio;s.fail('belem-intro','belem-loop','belem-bed');
 a.configureStageAudio(s.pack('belem'),'belem');a.setStageAudioActive(true);await s.gesture();
 assert.equal(s.requests.length,3);assert.equal(a.stageAudioStatus().decoded,0);assert.equal(a.stageAudioStatus().errors.length,3);
 s.fail();for(let i=0;i<5;i++)await s.gesture();assert.equal(s.requests.length,3,'no retry storm from input');
 a.sfx.toggleMute();a.sfx.toggleMute();await flush();
 assert.equal(s.requests.length,6);assert.equal(a.stageAudioStatus().decoded,3);assert.equal(a.stageAudioStatus().started,true);assert.deepEqual(a.stageAudioStatus().errors,[]);
 const starts=s.sources.length;for(let i=0;i<5;i++)await s.gesture();assert.equal(s.sources.length,starts);
 a.configureStageAudio(s.pack('other'),'other');a.selectStageAudio('other');await flush();a.selectStageAudio('belem');await flush();
 assert.equal(s.requests.filter(x=>x.startsWith('belem')).length,6,'successful complete pack is cached');
});
test('partial stage failure recovers every layer on resume and stops its old sources before replaying',async t=>{
 const s=await setup(t),a=s.audio;s.fail('belem-loop');a.configureStageAudio(s.pack('belem'),'belem');a.setStageAudioActive(true);await s.gesture();
 assert.equal(a.stageAudioStatus().decoded,2);assert.equal(s.active.size,2);const previous=[...s.active];
 s.fail();a.setStageAudioActive(false);a.setStageAudioActive(true);await flush();
 assert.equal(a.stageAudioStatus().decoded,3);assert.equal(s.active.size,3);assert.ok(previous.every(x=>!s.active.has(x)),'partial layers are not duplicated');assert.deepEqual(a.stageAudioStatus().errors,[]);
 const starts=s.sources.length;a.setStageAudioActive(false);a.setStageAudioActive(true);await flush();assert.equal(s.sources.length,starts,'healthy resume does not restart loops');
});
test('returning to a failed stage fetches it again instead of restoring a poisoned cache',async t=>{
 const s=await setup(t),a=s.audio;s.fail('belem-intro','belem-loop','belem-bed');a.configureStageAudio(s.pack('belem'),'belem');a.configureStageAudio(s.pack('other'),'other');a.setStageAudioActive(true);await s.gesture();
 a.selectStageAudio('other');await flush();s.fail();a.selectStageAudio('belem');await flush();
 assert.equal(s.requests.filter(x=>x.startsWith('belem')).length,6);assert.equal(a.stageAudioStatus().started,true);assert.equal(a.stageAudioStatus().decoded,3);assert.deepEqual(a.stageAudioStatus().errors,[]);
});

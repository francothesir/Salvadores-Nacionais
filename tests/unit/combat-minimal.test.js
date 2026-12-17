import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCombatFoley} from '../../src/ui/combat-foley.js';
import {ALL,HEROES} from '../../src/data/characters/index.js';
import {createMatch,step} from '../../src/core/match.js';
import {EMPTY_INPUT} from '../../src/core/input.js';
const setup=id=>{const st=createMatch({chars:[ALL[id],ALL.franco],training:true,seed:19});st.phase='fight';const cues=createCombatFoley();cues(st,'training');return{st,cues};};
test('ordinary attacks across the roster are quiet without contact, even at the release frame',()=>{
 for(const ch of HEROES){
  const {st,cues}=setup(ch.id);
  for(const [key,m]of Object.entries(ch.moves).filter(([,m])=>m.type==='normal'&&!m.spawn.length)){
   Object.assign(st.f[0],{moveKey:key,move:m,state:'attack',sf:m.hits[0]?.from??m.startup});st.frame++;st.events=[{t:'move',side:0,key,type:m.type}];
   assert.deepEqual(cues(st,'training',false),[],`${ch.id} ${key}`);
  }
 }
});
test('real misses remain silent while real landed punches have exactly one contact cue',()=>{
 for(const distance of [120,1000]){
  const {st,cues}=setup('dney');st.f[0].x=600;st.f[1].x=600+distance;let hits=0,heard=[];
  for(let i=0;i<55;i++){step(st,i?EMPTY_INPUT:{...EMPTY_INPUT,L:1});hits+=st.events.filter(e=>e.t==='hit').length;heard.push(...cues(st,'training'));}
  assert.equal(heard.filter(c=>c.clip.startsWith('impact-')).length,hits);
  if(distance===1000)assert.deepEqual(heard,[]);else assert.ok(hits>0);
 }
});
test('repeated confirmed hits alternate three actual takes, preserving light/medium/heavy weights',()=>{
 const{st,cues}=setup('mdep');
 for(const [power,family]of [['L','light'],['M','medium'],['H','heavy']]){
  const clips=[];for(let i=0;i<7;i++){st.frame++;st.events=[{t:'hit',side:0,power,combo:1}];const c=cues(st,'training');assert.equal(c.length,1);clips.push(c[0].clip);}
  assert.equal(new Set(clips).size,3);assert.ok(clips.every(c=>c.startsWith('impact-'+family)));for(let i=1;i<clips.length;i++)assert.notEqual(clips[i],clips[i-1]);
 }
});
test('same-frame duplicates retain the strongest impact, and simultaneous opponents remain audible',()=>{
 const{st,cues}=setup('mdep');st.events=[{t:'hit',side:0,power:'L'},{t:'hit',side:0,power:'H'},{t:'hit',side:1,power:'M'},{t:'block',side:1},{t:'block',side:1}];
 const clips=cues(st,'vs2');assert.deepEqual(clips.map(c=>c.clip),['impact-heavy','impact-medium','guard']);
 assert.equal(clips[0].side,0);assert.equal(clips[1].side,1);
});
test('normal press plus contact emits one dry hit without a synthetic motion or metallic counter layer',()=>{
 const{st,cues}=setup('mdep');const f=st.f[0];Object.assign(f,{state:'attack',moveKey:'5H',move:f.ch.moves['5H'],sf:f.ch.moves['5H'].hits[0].from});
 st.events=[{t:'move',side:0,type:'normal',key:'5H'},{t:'hit',side:0,power:'H',combo:1,ctr:true}];
 const clips=cues(st,'training');assert.equal(clips.length,1);assert.equal(clips[0].clip,'impact-heavy');assert.ok(clips[0].gain>.43);
});
test('new contact bank contains nine distinct short mono one-shots with clean boundaries',()=>{
 const bank=JSON.parse(readFileSync('production/audio/combat-minimalista/runtime.json'));
 assert.equal(bank.outputs.length,9);const hashes=new Set();
 for(const row of bank.outputs){assert.ok(row.duration>=.1&&row.duration<=.2);const b=readFileSync(row.file);assert.equal(b.readUInt32LE(24),24000);assert.equal(b.readUInt16LE(22),1);assert.equal(b.readInt16LE(44),0);assert.equal(b.readInt16LE(b.length-2),0);hashes.add(row.sha256);}
 assert.equal(hashes.size,9);assert.ok(bank.outputs.reduce((n,r)=>n+r.bytes,0)<70000);
});
test('playback bounds impact overlap, fades the retired tail, and keeps other effects independent',async()=>{
 const param=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(v){this.value=v;}}),node=()=>({gain:param(),connect(n){return n;},disconnect(){}}),sources=[];
 const a={state:'running',currentTime:4,destination:{},createGain:node,createDynamicsCompressor:()=>({...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()}),createBufferSource(){const s={...node(),playbackRate:param(),start(){sources.push(this);},stop(at){this.stoppedAt=at;}};return s;},decodeAudioData:async()=>({duration:.15})};
 const player=await import('../../src/ui/fighter-audio-player.js?minimal-voices');
 player.configureFighterAudio(Object.fromEntries(['impact-light','impact-light-b','impact-light-c','shot','reload'].map(id=>[id,'data:audio/wav;base64,AA=='])));
 await player.warmFighterAudio(a);
 for(const clip of ['impact-light','impact-light-b','shot','impact-light-c'])player.playFighterCue({clip,gain:.3,side:0});
 assert.ok(sources[0].stoppedAt>a.currentTime);assert.ok(!sources[2].stoppedAt);assert.equal(player.fighterAudioStatus().active,3);
 player.stopFighterAudio();assert.equal(player.fighterAudioStatus().active,0);assert.equal(sources[0].stoppedAt,undefined,'pause/mute stops even the retiring tail immediately');sources[0].onended();assert.equal(player.fighterAudioStatus().active,0);
});
test('offensive release, super startup and projectiles landing on the floor do not imply opponent contact',()=>{
 for(const hero of HEROES){
  const{st,cues}=setup(hero.id);
  st.events=[{t:'move',side:0,key:'5S',type:'special'},{t:'super',side:0,level:3},{t:'finale',side:0},...['shot','note','paint','vinyl','ambulance','slash'].map(kind=>({t:'spawn',kind,side:0})),{t:'strike',side:0,kind:'ambulance'},{t:'splash',kind:'paint'},{t:'splash',kind:'mala-voando'}];
  assert.deepEqual(cues(st,'training'),[],hero.id);
 }
});

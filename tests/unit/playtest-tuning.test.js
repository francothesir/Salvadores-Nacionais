import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL } from '../../src/data/characters/index.js';
import { FIGHTER_EXCLUSIVE_ART } from '../../src/data/fighter-exclusive-art.js';
import { startMove } from '../../src/core/fighter.js';
import { step } from '../../src/core/match.js';
import { animFor } from '../../src/render/anim.js';
import { spriteProgress } from '../../src/render/sprite-timing.js';
import { belgaAttackArt } from '../../src/render/belga-art.js';
import { majisEntityArt } from '../../src/render/majis-art.js';
import { spawnEntity } from '../../src/core/entities.js';
import { probeMove } from '../../tools/move-probes.mjs';
import { fight, run, I } from './helpers.js';

test('Belga repeated light inputs produce jab, body and rising finish, then must recover before restarting',()=>{
 const st=fight('belga','franco',900),events=[];
 for(let t=0;t<150;t++){
  step(st,t%6===0?I({L:1}):I());
  events.push(...st.events.filter(e=>e.t==='move').map(e=>({...e,frame:st.frame})));
 }
 assert.deepEqual(events.slice(0,3).map(e=>e.key),['5L','5LL','5LLL']);
 for(let n=0;n<events.length-1;n++)if(events[n].key==='5LLL'){
  assert.equal(events[n+1].key,'5L');
  assert.ok(events[n+1].frame-events[n].frame>=ALL.belga.moves['5LLL'].total,'extra mash cannot skip finisher recovery on whiff');
 }
 const held=fight('belga','franco',900),heldEvents=run(held,130,I({L:1}));
 assert.deepEqual(heldEvents.filter(e=>e.t==='move').map(e=>e.key),['5L'],'holding is not three separate presses');
});

test('Belga body punch stays blockable in both guards and rising finish can be blocked standing',()=>{
 const ch=ALL.belga;
 for(const guard of ['stand','low'])assert.ok(probeMove(ch,'5LL',{guard}).blocks>0);
 const standing=probeMove(ch,'5LLL',{guard:'stand'}),crouching=probeMove(ch,'5LLL',{guard:'low'});
 assert.ok(standing.blocks>0);assert.equal(standing.damage,0);assert.ok(crouching.blocks>0);assert.equal(crouching.damage,0);
 assert.equal(ch.moves['5LLL'].flags.string,undefined);assert.deepEqual(ch.moves['5LLL'].cancel,['super']);
});

test('Belga committed rising finish is punishable with medium after guard even at maximum BPM',()=>{
 for(const bpm of [0,4]){
  const st=fight('belga','franco',180),f=st.f[0],o=st.f[1];f.res.bpm=bpm;
  startMove(st,f,'5LLL');let blocked=false,replied=false;
  for(let t=0;t<140;t++){
   let input=I({x:1});
   if(blocked&&o.state!=='blockstun'){
    input=replied?I():I({M:1});replied=true;
   }
   step(st,I(),input);if(st.events.some(e=>e.t==='block'))blocked=true;
  }
  assert.ok(blocked&&replied);assert.ok(f.hp<f.maxHp,'medium must land during finisher recovery at BPM '+bpm);
 }
});

test('Belga new string uses exclusive grounded body/uppercut drawings at actual contact without changing combat timing',()=>{
 const ch=ALL.belga;
 assert.deepEqual(ch.spriteAlias,{});assert.deepEqual(ch.spritePending,[]);
 assert.equal(ch.spriteScale,.7631);
 for(const key of ['5LL','5LLL']){
  const m=ch.moves[key],f={ch,state:'attack',moveKey:key,move:m,sf:m.hits[0].from};
  const art=FIGHTER_EXCLUSIVE_ART.belga['golpe-'+key];assert.equal(art.pack,'belga-exclusive-20261212');assert.equal(art.strip,'golpe-'+key);
  assert.equal(art.timeline.sfToDrawing.length,m.total+1);assert.equal(art.timeline.sfToDrawing[m.hits[0].from],3);assert.equal(art.frames,6);
  const a=animFor(f,0);assert.equal(a.name,'golpe-'+key);assert.equal(Math.floor(spriteProgress(f,a)*6),3);
  assert.equal(belgaAttackArt(f).name,key==='5LL'?'fx-bate-estaca':'fx-gancho');f.sf=m.total-1;assert.equal(belgaAttackArt(f),null);
 }
 assert.equal(ch.moves['6H'].name,'Cruzado de Alcance');assert.equal(ch.moves['4H'].name,'Gancho Curto');
 assert.ok(ch.moves['6H'].startup>ch.moves['6S'].startup);assert.ok(ch.moves['6H'].range>ch.moves['6S'].range);
});

test('Majis Riff now reaches useful middle distance, stays blockable and can be jumped forward with timing',()=>{
 const ch=ALL.majis,mid=probeMove(ch,'5S',{gap:850}),far=probeMove(ch,'5S',{gap:1400});
 assert.ok(mid.hits>0);assert.equal(mid.damage,500);assert.equal(far.damage,0);
 for(const guard of ['stand','low'])assert.ok(probeMove(ch,'5S',{gap:450,guard}).blocks>0);
 const st=fight('majis','franco',650);startMove(st,st.f[0],'5S');
 for(let t=0;t<100;t++)step(st,I(),t>=10?I({x:-1,y:1}):I());
 assert.equal(st.f[1].hp,st.f[1].maxHp,'well-timed forward jump clears the note');
});

test('Majis Power Chord controls guitar distance but still loses a badly spaced close trade',()=>{
 for(const [gap,winner] of [[550,1],[600,0]]){
  const st=fight('majis','franco',gap);startMove(st,st.f[0],'6S');startMove(st,st.f[1],'5H');
  const events=run(st,100),hits=events.filter(e=>e.t==='hit');
  assert.ok(hits.some(e=>e.side===winner),'correctly spaced character should win at gap '+gap);
  assert.equal(st.f[winner].hp,st.f[winner].maxHp);
 }
 const block=probeMove(ALL.majis,'6S',{guard:'stand'});assert.ok(block.blocks>0);assert.ok(block.damage<1100);
});

test('Majis low wave telegraph and lifetime remain synchronized after quicker setup',()=>{
 const st=fight('majis','franco',450),f=st.f[0];f.moveKey='2S';
 const e=spawnEntity(st,f,ALL.majis.moves['2S'].spawn[0]);
 assert.equal(e.delay,18);assert.equal(e.artDelay,18);assert.equal(e.life,120);
 assert.equal(majisEntityArt(e).index,0);e.delay=0;e.age=48;assert.equal(majisEntityArt(e).index,2);
 for(const crouch of [false,true]){
  const guarded=fight('majis','franco',450);startMove(guarded,guarded.f[0],'2S');
  const events=run(guarded,90,I(),I({G:1,y:crouch?-1:0}));
  assert.ok(events.some(e=>e.t===(crouch?'block':'hit')),'stationary '+(crouch?'low':'standing')+' guard');
 }
});

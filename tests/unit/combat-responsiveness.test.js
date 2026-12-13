import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL, HEROES } from '../../src/data/characters/index.js';
import { SYS } from '../../src/data/system.js';
import { EMPTY_INPUT, newBuffer, feed } from '../../src/core/input.js';
import { createMatch, step } from '../../src/core/match.js';
import { startMove, spendGinga } from '../../src/core/fighter.js';
import { strikeBox } from '../../src/core/contact.js';
import { COMBOS } from '../../src/data/combos.js';
import { createRunner, runnerInput, createTracker, trackCombo } from '../../src/core/combos.js';
import { createDevices, readInput, readInputFrom, clearCombatInput, captureCombatInput, pollPad } from '../../src/ui/devices.js';
const input=x=>({...EMPTY_INPUT,...x});
const match=(a='franco',b='belga',gap=175)=>{const st=createMatch({chars:[ALL[a],ALL[b]],seed:3});st.phase='fight';st.f[0].x=1000;st.f[1].x=1000+gap;return st;};
function keyboard(){const target=new EventTarget(),d=createDevices(target);return{d,key(type,code){const e=new Event(type);Object.defineProperty(e,'code',{value:code});target.dispatchEvent(e);}};}

test('two short keyboard taps survive, include releases, and are independent of menu consumption',()=>{
 const {d,key}=keyboard();
 for(let i=0;i<2;i++){key('keydown','KeyJ');key('keyup','KeyJ');}
 d.pressed={};d.kbPressed={};
 assert.deepEqual(Array.from({length:5},()=>readInput(d).L),[1,0,1,0,0]);
});
test('touch taps retain their direction; simultaneous buttons retain shortcuts; clear removes stale taps',()=>{
 const {d}=keyboard();
 d.touch={down:true,S:true};captureCombatInput(d);d.touch={};captureCombatInput(d);
 assert.deepEqual(readInputFrom(d,'kb'),input({y:-1,S:1}));assert.equal(readInputFrom(d,'kb').S,0);
 d.touch={L:true};captureCombatInput(d);d.touch.M=true;captureCombatInput(d);d.touch={};captureCombatInput(d);
 const chord=readInputFrom(d,'kb');assert.equal(chord.L,1);assert.equal(chord.M,1);
 clearCombatInput(d);assert.deepEqual(readInputFrom(d,'kb'),EMPTY_INPUT);
});
test('source queues do not consume another player and catch-up never repeats a pressed edge',()=>{
 const {d,key}=keyboard();key('keydown','KeyJ');key('keyup','KeyJ');
 d.pads[0]={now:{M:true},pressed:{}};
 assert.equal(readInputFrom(d,0).M,1);assert.equal(readInputFrom(d,'kb').L,1);
 assert.equal(readInputFrom(d,'kb').L,0);
});
test('gamepad press/release observed on display frames survives until a simulation tick',t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator');let pressed=true;
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>[{index:0,id:'test',connected:true,buttons:[{pressed:false},{pressed:false},{pressed}],axes:[0,0]}]}});
 t.after(()=>previous?Object.defineProperty(globalThis,'navigator',previous):delete globalThis.navigator);
 const {d}=keyboard();pollPad(d);pressed=false;pollPad(d);
 assert.equal(readInputFrom(d,0).L,1);assert.equal(readInputFrom(d,0).L,0);
});

test('all calibrated active hitboxes are identical by facing and preserve their frame clock',()=>{
 for(const id of ['majis','chapuh','dney'])for(const key of ['5L','2L']){
  const st=match(id),f=st.f[0];startMove(st,f,key);
  for(const h of f.move.hits)for(let sf=h.from;sf<=h.to;sf++){
   f.sf=sf;f.face=1;const a=strikeBox(f,h);f.face=-1;assert.deepEqual(strikeBox(f,h),a,`${id}/${key}/${sf}`);
  }
 }
});
test('Majis range is independent of player slot and facing at the reported 290-unit boundary',()=>{
 const damage=[];
 for(const side of [0,1])for(const face of [-1,1]){
  const st=createMatch({chars:side?[ALL.franco,ALL.majis]:[ALL.majis,ALL.franco],seed:1});st.phase='fight';
  const f=st.f[side],o=st.f[1-side];f.x=1400;o.x=1400+face*290;f.face=face;o.face=-face;startMove(st,f,'5L');
  for(let i=0;i<60;i++)step(st);damage.push(o.maxHp-o.hp);
 }
 assert.deepEqual(damage,[0,0,0,0]);
});
test('perfect guard uses simulation time for both global freeze and impact stop',()=>{
 for(const kind of ['none','global','impact']){
  const st=match();startMove(st,st.f[0],'5L');st.f[0].sf=3;
  if(kind==='global')st.freeze=5;if(kind==='impact')st.f.forEach(f=>f.hitstop=5);
  const events=[];for(let t=0;t<12;t++){step(st,EMPTY_INPUT,input({G:1}));events.push(...st.events);}
  assert.ok(events.some(e=>e.t==='perfect'),kind);
 }
});
test('motion order during hitstop survives even while frame ages are frozen',()=>{
 const b=newBuffer();feed(b,input({x:1}),1,true);feed(b,input({x:-1,L:1}),1,true);assert.equal(b.cmdAt.L,'c1');
 const c=newBuffer();feed(c,input({y:-1}),1,true);feed(c,input({x:1,M:1}),1,true);assert.equal(c.cmdAt.M,'c2');
});
test('short jump has a recovery buffer and does not create an automatic double jump',()=>{
 const st=match('mdep');st.f[0].state='hitstun';st.f[0].stun=15;let jumps=0;
 for(let t=1;t<=60;t++){step(st,input(t===10?{y:1}:{}));jumps+=st.events.filter(e=>e.t==='jump').length;}
 assert.equal(jumps,1);
});

for(const ch of HEROES)test(`${ch.id}: all listed combos keep one continuous hit sequence against recovery guard`,()=>{
 for(const combo of COMBOS[ch.id])for(const side of [0,1]){
  const st=createMatch({chars:side?[ALL.franco,ch]:[ch,ALL.franco],seed:3});st.phase='fight';
  const f=st.f[side],o=st.f[1-side];f.x=1400;o.x=1400+(side?-175:175);f.face=side?-1:1;o.face=-f.face;f.super=3000;
  const runner=createRunner(combo,side),tracker=createTracker(combo,side);let open=false;
  for(let t=0;t<650&&!tracker.done;t++){
   const a=runnerInput(runner,st),b=input(open?{G:1}:{});step(st,...(side?[b,a]:[a,b]));trackCombo(tracker,st);
   if(st.events.some(e=>e.t==='hit'&&e.side===side))open=true;
  }
  assert.equal(tracker.done,true,`${combo.name}, side ${side}, reached ${tracker.best}`);
 }
});
test('tracker rejects a same-tick combo reset instead of crediting an unrelated last hit',()=>{
 const st=match(),t=createTracker({steps:['5L','5M']});
 st.f[1].comboHits=1;st.f[1].state='hitstun';st.events=[{t:'hit',side:0,key:'5L',combo:1}];trackCombo(t,st);
 st.events=[{t:'hit',side:0,key:'5M',combo:1}];trackCombo(t,st);assert.equal(t.done,false);assert.equal(t.idx,0);
});
test('Franco one-stock super confirms both hits without a grounded invulnerable gap',()=>{
 for(const gap of [160,175,280]){
  const st=match('franco','belga',gap);st.f[0].super=1000;startMove(st,st.f[0],'SA1');const hits=[];
  for(let i=0;i<180;i++){step(st);hits.push(...st.events.filter(e=>e.t==='hit'&&e.side===0));}
  assert.equal(hits.length,2,`gap ${gap}`);assert.deepEqual(hits.map(e=>e.combo),[1,2]);assert.equal(st.f[0].super,0);
 }
});
test('empty Dney super cannot spend meter or freeze time and reports why',()=>{
 const st=match('dney');const f=st.f[0];f.res.ammo=0;f.super=1000;
 assert.equal(startMove(st,f,'SA1'),false);assert.equal(f.super,1000);assert.equal(st.freeze,0);
 step(st,input({y:-1,X:1}));assert.equal(f.super,1000);assert.equal(st.freeze,0);assert.ok(st.events.some(e=>e.t==='pop'&&e.str.includes('RECARREGUE')));
});
test('an empty Dney shot is a click and cannot purchase a nonexistent Turbo',()=>{
 const st=match('dney'),f=st.f[0];f.res.ammo=0;
 step(st,input({S:1,G:1}));assert.equal(f.moveKey,'click');assert.equal(f.ginga,SYS.GINGA.max);
});
test('resource purchases have sufficient funds, exact cost still enters burnout, Turbo falls back to ordinary special',()=>{
 const st=match(),f=st.f[0];f.ginga=1;assert.equal(spendGinga(st,f,1000),false);assert.equal(f.ginga,1);
 step(st,input({S:1,G:1}));assert.equal(f.move.isTurbo,false);assert.equal(f.burnout,false);
 f.ginga=SYS.GINGA.pip;assert.equal(spendGinga(st,f,SYS.GINGA.pip),true);assert.equal(f.burnout,true);
});
test('difficulty consistently scales chip and armor while retaining nonlethal armor and chip protection',()=>{
 for(const kind of ['chip','armor']){
  const losses=[];
  for(const multiplier of [1,.45]){
   const st=match();st.dmgMul=[multiplier,1];if(kind==='armor')startMove(st,st.f[1],'blindado');
   startMove(st,st.f[0],kind==='chip'?'6S':'5L');let loss;
   for(let i=0;i<100;i++){
    const hp=st.f[1].hp;step(st,EMPTY_INPUT,input(kind==='chip'?{G:1}:{}));
    if(st.events.some(e=>e.t===(kind==='chip'?'block':'armor'))){loss=hp-st.f[1].hp;break;}
   }
   losses.push(loss);
  }
  assert.equal(losses[1],Math.round(losses[0]*.45),kind);
 }
});

test('tracker uses combo identity even if a new multihit sequence has a larger counter',()=>{
 const st=match(),t=createTracker({steps:['5L','5M']});
 st.f[1].comboHits=1;st.f[1].comboSerial=1;st.f[1].state='hitstun';
 st.events=[{t:'hit',side:0,key:'5L',combo:1}];trackCombo(t,st);
 st.f[1].comboHits=2;st.f[1].comboSerial=2;st.events=[{t:'hit',side:0,key:'5M',combo:2}];
 trackCombo(t,st);assert.equal(t.done,false);assert.equal(t.idx,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {locomotionPlan} from '../../tools/smoke-locomotion-plan.mjs';
import {ALL} from '../../src/data/characters/index.js';
import {HERO_ART_ACTIONS} from '../../src/data/hero-art-actions.js';
import {authoredActionView} from '../../src/render/authored-actions.js';
import {animFor} from '../../src/render/anim.js';
import {spriteProgress} from '../../src/render/sprite-timing.js';
import {locomotionClock} from '../../src/render/locomotion-clock.js';

for(const id of['franco','majis','chapuh','dney','mdep','trunks','cica','ryuchi'])for(const action of['andar','andar-tras','correr'])for(const face of[1,-1])
test(`synthetic smoke ${id}/${action}/${face} travels at its real speed and retains every native drawing`,()=>{
 const ch=ALL[id],plan=locomotionPlan(ch,action,{frames:80,face}),state=action==='correr'?'run':'walk';
 const f={ch,state,face,sf:0,x:plan[0].x,vx:plan[0].vx,y:0,spriteSource:{x:plan[0].x}},seen=new Set();
 let frames;
 for(const row of plan){
  Object.assign(f,row);f.spriteSource.x=f.x;
  const authored=authoredActionView(f,0,HERO_ART_ACTIONS),view=authored?.fighter||f,a=animFor(view,0);
  frames=authored?12:ch.spriteProfile==='twelve-frame'?12:ch.spriteProfile==='ten-frame'?10:6;
  if(id==='mdep' && action==='correr')frames=8;
  if(id==='cica' && action==='andar')frames=10;
  assert.ok(Math.abs(a.clock-row.distanceClock)<1e-9,'oracle clock follows measured displacement');
  seen.add(Math.floor(spriteProgress(view,a)*frames));
 }
 assert.deepEqual([...seen].sort((a,b)=>a-b),Array.from({length:frames},(_,i)=>i));
 assert.notEqual(plan.at(-1).x,plan[0].x);
 assert.equal(Math.sign(plan[0].vx),face*(action==='andar-tras'?-1:1));
});

test('slow and wall fixtures cannot masquerade as full-speed SF-only animation coverage',()=>{
 const ch=ALL.franco;
 for(const speedScale of[.76,0]){
  const plan=locomotionPlan(ch,'andar',{frames:36,speedScale});
  const f={ch,state:'walk',face:1,sf:0,x:1200,vx:plan[0].vx};let clock;
  for(const row of plan){Object.assign(f,row);clock=locomotionClock(f);}
  assert.ok(Math.abs(clock-35*speedScale)<1e-9);
  if(!speedScale)assert.equal(clock,0);
 }
});
test('locomotion samples reject an impossible path and leave nonlocomotion timing alone',()=>{
 assert.equal(locomotionPlan(ALL.franco,'pulo'),null);
 assert.equal(locomotionPlan(ALL.franco,'golpe-5L'),null);
 assert.throws(()=>locomotionPlan(ALL.franco,'andar',{frames:80,origin:2480}),/stage/);
 assert.throws(()=>locomotionPlan(ALL.franco,'andar',{frames:36,speedScale:NaN}),/Invalid/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL } from '../../src/data/characters/index.js';
import { createMatch,step } from '../../src/core/match.js';
import { createBrain,aiInput } from '../../src/core/ai.js';
import { EMPTY_INPUT } from '../../src/core/input.js';
import { captureMatch,restoreMatch,matchChecksum,replayMatch } from '../../src/core/replay.js';
import { createPlaytestRecorder } from '../../src/ui/playtest-recorder.js';
import { startMove } from '../../src/core/fighter.js';

test('partial snapshot restores active projectiles, move factory callbacks, forms, RNG and alias references',()=>{
 const st=createMatch({chars:[ALL.dney,ALL.djabo],seed:7183});st.phase='fight';st.f[0].super=1000;
 startMove(st,st.f[0],'SA1');for(let i=0;i<50;i++)step(st);
 const copy=restoreMatch(JSON.parse(JSON.stringify(captureMatch(st))));assert.equal(matchChecksum(copy),matchChecksum(st));
 for(let i=0;i<200;i++){step(st);step(copy);assert.equal(matchChecksum(copy),matchChecksum(st));}
 const barrier={behavior:'barrier',owner:0,lastHit:st.f[1].hitDone};st.ents.push(barrier);
 const aliased=restoreMatch(captureMatch(st));assert.equal(aliased.ents.at(-1).lastHit,aliased.f[1].hitDone);
});
test('full CPU capture replays every tick after JSON export even though decisions consume the RNG',()=>{
 const st=createMatch({chars:[ALL.majis,ALL.djabo],seed:891});const brains=[createBrain(2),createBrain(2)],rec=createPlaytestRecorder();
 for(let i=0;i<500;i++)step(st,aiInput(st,0,brains[0]),aiInput(st,1,brains[1]));
 rec.begin({build:'regression'}); // intentionally begin mid-fight
 for(let i=0;i<1200;i++){
  const inputs=brains.map((b,i)=>aiInput(st,i,b));rec.beforeStep(st);step(st,...inputs);rec.recordStep(st,...inputs);
 }
 const data=JSON.parse(JSON.stringify(rec.stop()));assert.equal(data.matches[0].metadata.partial,true);
 const replay=replayMatch(data.matches[0],data.inputColumns);assert.equal(matchChecksum(replay),matchChecksum(st));
 data.matches[0].frames[10].checksum='wrong';assert.throws(()=>replayMatch(data.matches[0],data.inputColumns),/diverged/);
});
test('manual boundaries are captured and legacy post-step-only logs remain explicitly nonreplayable',()=>{
 const st=createMatch({chars:[ALL.franco,ALL.belga],seed:3}),rec=createPlaytestRecorder();rec.begin();
 for(let i=0;i<10;i++){
  if(i===5){st.f[0].hp=10;rec.note(st,{t:'trainingReset',source:'test'});}
  rec.beforeStep(st);step(st);rec.recordStep(st,EMPTY_INPUT,EMPTY_INPUT);
 }
 const data=rec.stop();assert.equal(matchChecksum(replayMatch(data.matches[0])),matchChecksum(st));
 rec.begin();step(st);rec.recordStep(st,EMPTY_INPUT,EMPTY_INPUT);
 assert.throws(()=>replayMatch(rec.stop().matches[0]),/no complete/);
});

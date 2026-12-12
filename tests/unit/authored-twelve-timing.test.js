import test from 'node:test';
import assert from 'node:assert/strict';
import dney from '../../src/data/characters/dney.js';
import franco from '../../src/data/characters/franco.js';
import { spriteProgress } from '../../src/render/sprite-timing.js';
import { validateAuthoredTwelveTimeline as validate } from '../../src/render/authored-twelve-timing.js';

const animation = { name: 'unused', p: 0 };
const drawing = f => Math.floor(spriteProgress(f, animation) * 12);
const fighter = (key, timeline) => ({ ch: { ...dney, spriteProfile: 'twelve-frame', spriteArtTimelines: { both: { ['golpe-' + key]: timeline } } }, state: 'attack', move: dney.moves[key], moveKey: key, face: 1, sf: 0, holdT: 0 });

test('explicit art timeline shows all twelve drawings in a real fifteen-SF normal without mutating combat', () => {
  const timeline = { sfToDrawing: [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 10, 10, 11] };
  const f = fighter('5L', timeline), before = JSON.stringify(f.move);
  assert.deepEqual(validate(timeline, f.move.total), []);
  const indices = Array.from({ length: f.move.total }, (_, sf) => drawing({ ...f, sf }));
  assert.equal(new Set(indices).size, 12);
  assert.equal(indices[f.move.hits[0].from], 4);
  assert.equal(indices[f.move.hits[0].to], 6);
  assert.equal(JSON.stringify(f.move), before);
});

test('reload cycles only the held drawings and exits into recovery when simulation SF resumes', () => {
  const frames = Array.from({ length: dney.moves['2S'].total }, (_, sf) => sf < 12 ? Math.min(3, Math.floor(sf / 3)) : sf <= 13 ? 4 : Math.min(11, 9 + Math.floor((sf - 14) / 4)));
  const timeline = { sfToDrawing: frames, hold: { drawings: [4, 5, 6, 7, 8, 7, 6, 5], sfPerDrawing: 1 } };
  const f = fighter('2S', timeline);
  assert.deepEqual(validate(timeline, f.move), []);
  assert.deepEqual(Array.from({ length: 8 }, (_, holdT) => drawing({ ...f, sf: 13, holdT })), timeline.hold.drawings);
  assert.equal(drawing({ ...f, sf: 14, holdT: 50 }), 9);
  assert.equal(drawing({ ...f, sf: 24, holdT: 60 }), 11);
  const held = { ...f, sf: 13, holdT: 5 }, counters = [held.sf, held.holdT];
  for (let i = 0; i < 20; i++) assert.equal(drawing(held), 7, 'rendering cannot advance a held subcycle');
  assert.deepEqual([held.sf, held.holdT], counters);
});

test('each real SA1 release can select its own contact pose instead of one linear first-to-last span', () => {
  const move = dney.moves.SA1;
  const frames = Array.from({ length: move.total }, (_, sf) => sf < 9 ? Math.min(3, Math.floor(sf / 3)) : sf <= 32 ? 3 : sf < 48 ? 10 : 11);
  move.spawn.forEach((s, i) => frames[s.at] = 4 + i);
  const timeline = { sfToDrawing: frames }, f = fighter('SA1', timeline);
  assert.deepEqual(validate(timeline, move.total), []);
  assert.deepEqual(move.spawn.map(s => drawing({ ...f, sf: s.at })), [4, 5, 6, 7, 8, 9]);
  assert.equal(drawing({ ...f, sf: 10 }), 3, 'a gap may select authored aim/recoil recovery');
});

test('left and turbo maps are independent; existing unconfigured Franco retains its original timeline', () => {
  const f = fighter('5L', { sfToDrawing: Array(15).fill(4) });
  f.ch.spriteArtTimelines = { right: { 'golpe-5L': { sfToDrawing: [4] }, 'golpe-5L-turbo': { sfToDrawing: [8] } }, left: { 'golpe-5L': { sfToDrawing: [6] } } };
  assert.equal(drawing(f), 4); assert.equal(drawing({ ...f, face: -1 }), 6);
  assert.equal(drawing({ ...f, move: { ...f.move, isTurbo: true } }), 8);
  const original = { ch: franco, state: 'attack', move: franco.moves['5L'], moveKey: '5L', sf: 6 };
  assert.equal(spriteProgress(original, animation), spriteProgress({ ...original, ch: { ...franco, spriteArtTimelines: {} } }, animation));
});

test('delivery validation refuses unreachable drawings, wrong durations and invalid hold loops', () => {
  assert.ok(validate({ sfToDrawing: Array(15).fill(4) }, 15).some(e => /unreachable/.test(e)));
  assert.ok(validate({ sfToDrawing: [12] }, 15).length);
  assert.ok(validate({ sfToDrawing: Array.from({ length: 12 }, (_, i) => i), hold: { drawings: [4], sfPerDrawing: 0 } }, 12).length);
});

test('sparse facing libraries fall back per action to the shared map',()=>{
 const f=fighter('5L',{sfToDrawing:[4]});
 f.ch.spriteArtTimelines.left={'golpe-5M':{sfToDrawing:[8]}};
 assert.equal(drawing({...f,face:-1}),4);
});

test('post-grab state clocks cannot replay preparation and may use explicit grip/release phases',()=>{
 const move=dney.moves.throw;
 const timeline={sfToDrawing:Array.from({length:move.total},(_,i)=>i<4?i:Math.min(11,8+Math.floor((i-4)/4))),
  phases:{throwing:{sfToDrawing:Array.from({length:14},(_,i)=>4+Math.floor(i*4/14))},throwEnd:{sfToDrawing:Array.from({length:22},(_,i)=>8+Math.min(3,Math.floor(i*4/22)))}}};
 assert.deepEqual(validate(timeline,move),[]);
 const f=fighter('throw',timeline),a={name:'golpe-throw',p:0};
 const index=(state,sf)=>Math.floor(spriteProgress({...f,state,sf,move:null,moveKey:null},a)*12);
 assert.equal(index('throwing',0),4);assert.equal(index('throwing',13),7);
 assert.equal(index('throwEnd',0),8);assert.equal(index('throwEnd',21),11);
 delete timeline.phases;
 assert.equal(index('throwing',0),4,'fallback holds the grip instead of replaying reach');
 assert.equal(index('throwEnd',0),9,'fallback uses recovery after the real release');
});

test('a real move cannot claim drawing coverage from a hold or throw phase it never enters',()=>{
 const sfToDrawing=Array.from({length:dney.moves['5L'].total},(_,i)=>Math.min(11,i));
 assert.ok(validate({sfToDrawing,hold:{drawings:[4,5],sfPerDrawing:1}},dney.moves['5L']).some(s=>s.includes('real held move')));
 assert.ok(validate({sfToDrawing,phases:{throwEnd:{sfToDrawing:Array(22).fill(11)}}},dney.moves['5L']).some(s=>s.includes('real throw')));
 assert.ok(validate({sfToDrawing,phases:{throwEnd:{sfToDrawing:[8,9,10,11]}}},dney.moves.throw).length);
});

test('coverage respects the actual finite hold and rejects stateful maps with only a duration',()=>{
 const timeline={sfToDrawing:Array.from({length:dney.moves['2S'].total},(_,i)=>Math.min(3,i)),hold:{drawings:[4,5,6,7,8,9,10,11],sfPerDrawing:100}};
 assert.ok(validate(timeline,dney.moves['2S']).some(s=>s.includes('unreachable')));
 timeline.hold.sfPerDrawing=8;
 assert.deepEqual(validate(timeline,dney.moves['2S']),[]);
 assert.ok(validate(timeline,dney.moves['2S'].total).some(s=>s.includes('real move metadata')));
 assert.ok(validate(timeline,{...dney.moves['2S'],hold:{at:25,max:60}}).some(s=>s.includes('hold bounds')));
 const forged={sfToDrawing:Array(48).fill(0),phases:{throwing:{sfToDrawing:Array.from({length:14},(_,i)=>1+i%11)}}};
 assert.ok(validate(forged,48).some(s=>s.includes('real move metadata')));
});

test('the held SF replaces rather than supplements the ordinary drawing for coverage',()=>{
 const move=dney.moves['2S'],sfToDrawing=Array.from({length:move.total},(_,i)=>Math.min(10,i));
 sfToDrawing[move.hold.at]=11;
 const timeline={sfToDrawing,hold:{drawings:[4,5,6,7],sfPerDrawing:2}};
 assert.ok(validate(timeline,move).some(s=>s.includes('unreachable')));
 const f=fighter('2S',timeline);
 assert.equal(drawing({...f,sf:move.hold.at,holdT:0}),4);
 timeline.sfToDrawing[move.total-1]=11;
 assert.deepEqual(validate(timeline,move),[]);
});

test('a forward-only release is valid only for real throws with explicit post-grab phases', () => {
  const t={sfToDrawing:Array.from({length:12},(_,i)=>i),throwDirection:'forward',phases:{throwing:{sfToDrawing:Array(14).fill(4)},throwEnd:{sfToDrawing:Array(22).fill(7)}}};
  assert.deepEqual(validate(t,{total:12,type:'throw'}),[]);
  assert.ok(validate({...t,throwDirection:'backward'},{total:12,type:'throw'}).length);
  assert.ok(validate({...t,phases:undefined},{total:12,type:'throw'}).length);
  assert.ok(validate({...t,phases:{}},{total:12,type:'throw'}).length);
  assert.ok(validate({...t,phases:{throwing:t.phases.throwing}},{total:12,type:'throw'}).length);
  assert.ok(validate({...t,phases:{throwEnd:t.phases.throwEnd}},{total:12,type:'throw'}).length);
  assert.ok(validate(t,{total:12,type:'normal'}).length);
});

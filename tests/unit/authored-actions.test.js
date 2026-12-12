import test from 'node:test';
import assert from 'node:assert/strict';
import { authoredActionPacks, authoredActionView, createAuthoredActionSelector } from '../../src/render/authored-actions.js';
import { animFor } from '../../src/render/anim.js';
import { spriteProgress } from '../../src/render/sprite-timing.js';

const entry = (pack, extra = {}) => ({ pack, runtimeScale: .768, cycleFrames: 80, ...extra });
const library = { majis: {
  parado: { right: entry('majis-hd12'), left: entry('majis-hd12-esquerda') },
  'golpe-5H': { right: entry('majis-hd12', { timeline: { sfToDrawing: Array.from({ length: 24 }, (_, i) => Math.floor(i / 2)) } }) },
  'golpe-5H-turbo': { left: entry('majis-hd12-esquerda') },
  'tonto-colapso': { left: entry('majis-hd12-esquerda') },
} };
const fighter = extra => ({ ch: { id: 'majis', spriteScale: 1, spriteProfile: 'four-frame', spriteAlias: { parado: 'old' }, spriteStripScale: { majis: { parado: 2 } } }, face: 1, state: 'idle', sf: 0, ...extra });

test('per-action art uses its own scale, facing and clock without changing fighter metadata', () => {
  for (const face of [1, -1]) {
    const f = fighter({ face, sf: 40 });
    const before = structuredClone(f);
    const selected = authoredActionView(f, 10000, library);
    assert.deepEqual(f, before);
    assert.equal(selected.fighter.ch.spriteScale, .768);
    assert.equal(selected.fighter.ch.spriteAlias, undefined);
    assert.equal(selected.fighter.ch.spriteStripScale, undefined);
    assert.equal(selected.fighter.ch.spriteFacingPacks[face < 0 ? 'left' : 'right'], face < 0 ? 'majis-hd12-esquerda' : 'majis-hd12');
    assert.equal(spriteProgress(selected.fighter, selected.animation), .5);
    assert.equal(selected.fighter.spriteSource, f);
  }
  assert.deepEqual(authoredActionPacks(fighter().ch, library), ['majis-hd12', 'majis-hd12-esquerda']);
});

test('unapproved action and facing keep the entire legacy animation path', () => {
  const f = fighter({ state: 'wakeup', sf: 4 });
  const old = animFor(f, 40);
  assert.equal(authoredActionView(f, 40, library), null);
  assert.deepEqual(animFor(f, 40), old);
  assert.equal(authoredActionView(fighter({ state: 'attack', face: -1, moveKey: '5H', move: { total: 24, startup: 8, active: 2, hits: [], spawn: [] } }), 4, library), null);
});

test('late decoding waits for the next action episode; loops may upgrade at a loop boundary', () => {
  const select = createAuthoredActionSelector();
  const f = fighter();
  const candidate = authoredActionView(f, 0, library);
  assert.equal(select(f, candidate, false), null);
  f.sf = 30;
  assert.equal(select(f, candidate, true), null);
  f.sf = 80;
  assert.equal(select(f, candidate, true), candidate);
  f.state = 'attack'; f.sf = 0;
  const attack = { ...candidate, animation: { name: 'golpe-5H', loop: false } };
  assert.equal(select(f, attack, false), null);
  f.sf = 20;
  assert.equal(select(f, attack, true), null);
  f.sf = 0;
  assert.equal(select(f, attack, true), attack);
  assert.equal(select(f, attack, false), null); // released/failed bitmap cannot be used
  f.sf = 1;
  assert.equal(select(f, attack, true), null, 'a reload cannot re-upgrade midway through this action');
});

test('turbo and physical state variants cannot silently borrow an approved normal move', () => {
  const base = fighter({ state: 'attack', face: -1, moveKey: '5H', move: { total: 24, startup: 8, active: 2, hits: [], spawn: [], isTurbo: true } });
  assert.equal(authoredActionView(base, 0, library).animation.name, 'golpe-5H-turbo');
  assert.equal(authoredActionView({ ...base, face: 1 }, 0, library), null);
  assert.equal(authoredActionView(fighter({ state: 'crumple', face: -1 }), 0, library).animation.name, 'tonto-colapso');
  assert.equal(authoredActionView(fighter({ state: 'techroll', rollDir: -1 }), 0, library), null);
});

test('forward-only native throws keep the unapproved backward grip and release on the complete legacy path', () => {
  const timeline = {throwDirection:'forward',sfToDrawing:[0],phases:{throwing:{sfToDrawing:[4]},throwEnd:{sfToDrawing:[7]}}};
  const throws = {majis:{'golpe-throw':{right:entry('majis-hd12',{timeline}),left:entry('majis-hd12-esquerda',{timeline})}}};
  for (const face of [1,-1]) for (const state of ['throwing','throwEnd']) {
    const f=fighter({face,state,sf:0,throwDir:-1});const before=structuredClone(f);
    assert.equal(authoredActionView(f,0,throws),null);assert.deepEqual(f,before);
    assert.ok(authoredActionView({...f,throwDir:1},0,throws));
  }
  const unmarked={majis:{'golpe-throw':{right:entry('majis-hd12',{timeline:{...timeline,throwDirection:undefined}})}}};
  assert.ok(authoredActionView(fighter({state:'throwing',throwDir:-1}),0,unmarked),'independently approved unrestricted throw is not restricted globally');
});

test('a loaded jump keeps one presentation path across takeoff, air and landing', () => {
  const f = fighter({ state: 'prejump', sf: 0 });
  const jump = { animation: { name: 'pulo' }, item: entry('majis-hd12', { timingMode: 'physics' }) };
  const select = createAuthoredActionSelector();
  assert.equal(select(f,jump,false),null);
  f.sf=3;
  assert.equal(select(f,jump,true),null);
  f.state='air';f.sf=0;
  assert.equal(select(f,jump,true),null);
  f.sf=37;select(f,jump,true);
  f.state='land';f.sf=0;
  assert.equal(select(f,jump,true),null);
  f.state='prejump';f.sf=0;
  assert.equal(select(f,jump,true),jump);
  f.state='air';f.sf=0;
  assert.equal(select(f,jump,true),jump);
});

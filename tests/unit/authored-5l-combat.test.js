import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL } from '../../src/data/characters/index.js';
import { SYS } from '../../src/data/system.js';
import { EMPTY_INPUT } from '../../src/core/input.js';
import { createMatch, step } from '../../src/core/match.js';
import { HERO_ART_ACTIONS } from '../../src/data/hero-art-actions.js';
import { authoredActionView } from '../../src/render/authored-actions.js';
import { spriteProgress } from '../../src/render/sprite-timing.js';
import { animFor } from '../../src/render/anim.js';
import { validateAuthoredTwelveTimeline } from '../../src/render/authored-twelve-timing.js';

// Accepted combat contract before the art-only integration. Do not tune core
// or damage to make these drawings pass; a gameplay change needs its own review.
const BASE = {
  majis: { total: 16, startup: 5, from: 6, to: 8, damage: 300, width: 186 },
  chapuh: { total: 14, startup: 3, from: 4, to: 6, damage: 276, width: 166 },
  dney: { total: 15, startup: 4, from: 5, to: 7, damage: 258, width: 138 },
};
// Presentation contract supplied by coordination. Majis [4,5,6] remains
// conditional on the separate visual review of corrected source drawings;
// passing this mapping test does not approve that candidate art.
const CONTACT_DRAWINGS = { majis: [4, 5, 6], chapuh: [4, 4, 4], dney: [4, 4, 4] };
// Measured maximum authored reach, plus 86 units for Franco's facing arm.
// These values are pinned independently of the solver's collision tables.
// Gameplay review: both sides use the approved right-side envelope.
const STANDING_EDGE = { majis: {right:280,left:280}, chapuh:{right:237,left:237}, dney:{right:274,left:274} };
const input = extra => ({ ...EMPTY_INPUT, ...extra });
const outcomes = new Set(['hit', 'block', 'perfect']);

function position(st, face, gap) {
  st.f[0].x = 1200;
  st.f[1].x = 1200 + face * gap;
}

function match(id, face, gap = 180) {
  const st = createMatch({ chars: [ALL[id], ALL.franco], training: false, seed: 51 });
  for (let i = 0; i <= SYS.INTRO_FRAMES && st.phase === 'intro'; i++) step(st);
  assert.equal(st.phase, 'fight', 'the real intro must transition into combat');
  assert.equal(st.training, false);
  position(st, face, gap);
  step(st);
  assert.equal(st.f[0].face, face);
  return st;
}

function advance(st, in0 = EMPTY_INPUT, in1 = EMPTY_INPUT, trace = []) {
  const f = st.f[0];
  const before = { state: f.state, sf: f.sf, hitstop: f.hitstop,
    defenderSf: st.f[1].sf, defenderHitstop: st.f[1].hitstop };
  step(st, in0, in1);
  const sample = { before, state: f.state, sf: f.sf, hitstop: f.hitstop,
    moveKey: f.moveKey, move: f.move, events: st.events.map(e => ({ ...e })) };
  trace.push(sample);
  if (before.hitstop > 0) assert.equal(f.sf, before.sf, 'hitstop must not advance the attack SF');
  if (before.defenderHitstop > 0) assert.equal(st.f[1].sf, before.defenderSf, 'hitstop must not advance the defender SF');
  return sample;
}

function attack(st, { block = false, hold = false } = {}) {
  const trace = [], guard = block ? input({ G: 1 }) : EMPTY_INPUT;
  // Avoid perfect-guard timing so the ordinary block branch is tested.
  if (block) for (let i = 0; i < 8; i++) advance(st, EMPTY_INPUT, guard);
  const hp = st.f[1].hp, ginga = st.f[1].ginga;
  advance(st, input({ L: 1 }), guard, trace);
  assert.equal(st.f[0].moveKey, '5L', 'a real L input must select 5L');
  for (let i = 0; i < 80; i++) advance(st, hold ? input({ L: 1 }) : EMPTY_INPUT, guard, trace);
  assert.equal(st.f[0].state, 'idle');
  assert.equal(st.f[0].move, null);
  assert.equal(st.f[0].moveKey, null);
  assert.equal(st.phase, 'fight');
  return { trace, hp, ginga, events: trace.flatMap(s => s.events) };
}

function assertAttackClock(trace, base) {
  const clocks = trace.filter(s => s.state === 'attack').map(s => s.sf);
  assert.deepEqual([...new Set(clocks)], Array.from({ length: base.total }, (_, i) => i));
  for (const sample of trace) for (const e of sample.events) if (outcomes.has(e.t)) {
    assert.ok(sample.sf >= base.from && sample.sf <= base.to, `${e.t} outside the real active window at SF${sample.sf}`);
  }
}

for (const [id, base] of Object.entries(BASE)) {
  test(`[core] ${id}: immutable 5L duration, hit window, damage and box`, () => {
    const m = ALL[id].moves['5L'];
    assert.equal(m.total, base.total);
    assert.equal(m.startup, base.startup);
    assert.equal(m.active, 3);
    assert.equal(m.recovery, 8);
    assert.equal(m.hits.length, 1);
    assert.deepEqual(m.hits[0].box, { x: 30, y: 290, w: base.width, h: 80 });
    assert.deepEqual([m.hits[0].from, m.hits[0].to, m.hits[0].dmg], [base.from, base.to, base.damage]);
    assert.equal(m.hits[0].stop, 8);
    assert.equal(m.hits[0].chip, 0);
    assert.deepEqual(m.motion, []);
    assert.deepEqual(m.spawn, []);
  });

  test(`[presentation] ${id}/left: a right-only approved library keeps the complete legacy 5L path`, () => {
    // Exercise this fallback even if production later opts both facings in.
    // This is an in-memory selection fixture, never a metadata-file mutation.
    const rightOnly = { ...HERO_ART_ACTIONS, [id]: { ...HERO_ART_ACTIONS[id],
      'golpe-5L': { right: HERO_ART_ACTIONS[id]?.['golpe-5L']?.right } } };
    const st = match(id, -1), { trace } = attack(st);
    for (const sample of trace.filter(s => s.state === 'attack')) {
      const f = { ...st.f[0], state: sample.state, sf: sample.sf, face: -1,
        move: sample.move, moveKey: sample.moveKey };
      const original = animFor(f, 9876);
      assert.equal(authoredActionView(f, 9876, rightOnly), null);
      assert.deepEqual(animFor(f, 9876), original);
      assert.equal(f.ch, ALL[id]);
      assert.equal(f.move, ALL[id].moves['5L']);
    }
  });

  for (const face of [1, -1]) {
    const direction = face === 1 ? 'right' : 'left';
    for (const kind of ['hit', 'block', 'whiff']) {
      test(`[core] ${id}/${direction}: L ${kind}, one event, hitstop and idle`, () => {
        const st = match(id, face, kind === 'whiff' ? 650 : 180);
        const beforeMove = structuredClone(ALL[id].moves['5L']);
        const { trace, hp, ginga, events } = attack(st, { block: kind === 'block' });
        assertAttackClock(trace, base);
        assert.equal(events.filter(e => e.t === 'move' && e.side === 0 && e.key === '5L').length, 1);
        const contacts = events.filter(e => outcomes.has(e.t));
        assert.equal(contacts.length, kind === 'whiff' ? 0 : 1);
        if (kind === 'hit') {
          assert.equal(contacts[0].t, 'hit');
          assert.equal(contacts[0].key, '5L');
          assert.equal(contacts[0].side, 0);
          assert.equal(contacts[0].dmg, base.damage);
          assert.equal(hp - st.f[1].hp, base.damage, 'non-training HP must retain the exact damage');
          assert.ok(trace.some(s => s.before.hitstop > 0));
        } else if (kind === 'block') {
          assert.equal(contacts[0].t, 'block');
          assert.equal(contacts[0].side, 1);
          assert.equal(st.f[1].hp, hp);
          assert.ok(st.f[1].ginga < ginga);
          assert.ok(trace.some(s => s.before.hitstop > 0));
        } else {
          assert.equal(st.f[1].hp, hp);
          assert.ok(trace.every(s => s.hitstop === 0));
        }
        assert.deepEqual(ALL[id].moves['5L'], beforeMove);
      });
    }

    test(`[core] ${id}/${direction}: exact reach boundary is strict, with inside and outside controls`, () => {
      const boundary = STANDING_EDGE[id][direction];
      for (const offset of [-0.5, 0, 0.5]) {
        const st = match(id, face, boundary + offset);
        const { events } = attack(st);
        assert.equal(events.filter(e => e.t === 'hit').length, offset < 0 ? 1 : 0,
          `gap=${boundary + offset}; touching boxes alone must not count as overlap`);
      }
    });

    test(`[core] ${id}/${direction}: entering at the last active SF hits; entering after it whiffs`, () => {
      for (const lastActive of [true, false]) {
        const st = match(id, face, 650), trace = [];
        advance(st, input({ L: 1 }), EMPTY_INPUT, trace);
        const waitUntil = lastActive ? base.to - 1 : base.to;
        while (st.f[0].sf < waitUntil) advance(st, EMPTY_INPUT, EMPTY_INPUT, trace);
        position(st, face, 180);
        advance(st, EMPTY_INPUT, EMPTY_INPUT, trace);
        for (let i = 0; i < 50; i++) advance(st, EMPTY_INPUT, EMPTY_INPUT, trace);
        const contacts = trace.flatMap(s => s.events).filter(e => e.t === 'hit');
        assert.equal(contacts.length, lastActive ? 1 : 0);
        if (lastActive) assert.equal(trace.find(s => s.events.some(e => e.t === 'hit')).sf, base.to);
        assert.equal(st.f[0].state, 'idle');
      }
    });

    test(`[core] ${id}/${direction}: holding L cannot duplicate damage; three released activations remain independent`, () => {
      const st = match(id, face), initialHp = st.f[1].hp;
      const events = [];
      for (let attempt = 0; attempt < 3; attempt++) {
        position(st, face, 180);
        const result = attack(st, { hold: true });
        events.push(...result.events);
        advance(st); // release before the next activation; no state reset
        assert.equal(st.f[1].hp, initialHp - (attempt + 1) * base.damage);
      }
      assert.equal(events.filter(e => e.t === 'move').length, 3);
      assert.equal(events.filter(e => e.t === 'hit').length, 3);
      if (id === 'dney') assert.equal(st.f[0].res.ammo, 6, 'a jab must not spend ammunition');
    });

    test(`[presentation] ${id}/${direction}: metadata opt-in preserves all twelve drawings and the real contact clock`, () => {
      const st = match(id, face);
      const item = HERO_ART_ACTIONS[id]?.['golpe-5L']?.[direction];
      const { trace } = attack(st);
      const moveBefore = structuredClone(ALL[id].moves['5L']);
      if (item) assert.deepEqual(validateAuthoredTwelveTimeline(item.timeline, ALL[id].moves['5L']), []);
      const seen = new Set();
      for (const sample of trace.filter(s => s.state === 'attack')) {
        const f = { ...st.f[0], state: sample.state, sf: sample.sf, face, move: sample.move, moveKey: sample.moveKey };
        const view = authoredActionView(f, 99999, HERO_ART_ACTIONS);
        if (!item) {
          const legacy = animFor(f, 99999);
          assert.equal(view, null, 'unapproved facing must stay entirely on its legacy path');
          assert.equal(legacy.name, 'golpe-5L');
          continue;
        }
        assert.ok(view);
        assert.equal(view.animation.name, 'golpe-5L');
        assert.equal(view.item, item);
        const drawing = Math.floor(spriteProgress(view.fighter, view.animation) * 12);
        seen.add(drawing);
        assert.equal(drawing, item.timeline.sfToDrawing[sample.sf]);
        if (sample.sf >= base.from && sample.sf <= base.to) assert.equal(drawing, CONTACT_DRAWINGS[id][sample.sf - base.from],
          'declared contact indices must match the current presentation contract; visual acceptance is separate');
        if (sample.before.hitstop > 0) assert.equal(item.timeline.sfToDrawing[sample.before.sf], drawing);
      }
      if (item) assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i));
      assert.deepEqual(ALL[id].moves['5L'], moveBefore, 'presentation must not mutate combat metadata');
    });
  }
}

test('[integration] all three targeted right-facing 5L actions have explicit opt-in metadata', () => {
  for (const id of Object.keys(BASE)) assert.ok(HERO_ART_ACTIONS[id]?.['golpe-5L']?.right,
    `${id}/right 5L integration is not present yet; core tests may run separately during preparation`);
});

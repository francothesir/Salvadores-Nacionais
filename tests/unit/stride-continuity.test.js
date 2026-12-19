import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { ALL } from '../../src/data/characters/index.js';
import { HERO_ART_ACTIONS } from '../../src/data/hero-art-actions.js';
import { SYS } from '../../src/data/system.js';
import { animFor } from '../../src/render/anim.js';
import { spriteProgress } from '../../src/render/sprite-timing.js';
import { evadeView, retreatOffset } from '../../src/render/stride-timing.js';
import { createMotionPreview } from '../../tools/lib/motion-preview.mjs';

for (const id of ['majis','ryuchi','chapuh','dney','franco','mdep','cica']) {
  test(id + ' preserves travel through three dash/run/brake transitions', () => {
    const f = { ch: ALL[id], face: 1, x: 0, vx: SYS.DASH.runSpeed };
    let tick = 0, previous = 0;
    for (let n = 0; n < 3; n++) {
      for (const state of ['dash','run','runstop']) {
        for (let sf = 0; sf < 5; sf++) {
          Object.assign(f, { state, sf, x: f.x + f.vx });
          const a = animFor(f, ++tick);
          assert.equal(a.name, 'correr');
          if (tick > 1 && !(state === 'dash' && sf === 0)) previous++;
          assert.equal(a.clock, previous);
          assert.equal(animFor(f, tick).clock, previous, 'second render of the same tick');
        }
      }
      animFor(Object.assign(f, { state: 'idle', sf: 0 }), ++tick);
      animFor(Object.assign(f, { state: 'walk', sf: 0 }), ++tick);
      const start = animFor(Object.assign(f, { state: 'dash', sf: 0 }), ++tick);
      assert.equal(start.clock, previous, 'short second tap resumes without adding walk distance');
      f.sf++;
      assert.equal(animFor(f, ++tick).clock, previous, 'blocked at a wall');

    }
    animFor(Object.assign(f, { state: 'idle', sf: SYS.DASH.tapWindow + 1 }), ++tick);
    assert.equal(animFor(Object.assign(f, { state: 'run', sf: 0 }), ++tick).clock, 0);
  });
}

test('Majis runs on a fixed, compensated scale and both HD facings close in 24 ticks', () => {
  for (const side of ['left','right']) {
    for (const id of ['majis','dney','chapuh']) {
      const { correr, parado } = HERO_ART_ACTIONS[id];
      const run = correr[side];
      assert.equal(run.runtimeScale, parado[side].runtimeScale * (id === 'majis' ? .91 : 1));
      assert.equal(run.cycleFrames, 24);
      assert.deepEqual(run.timeline.sfToDrawing, Array.from({length: 24}, (_, i) => Math.floor(i/2)));
    }
  }
});

test('recovery over idle is visual only and immediately cancellable', () => {
  for (const id of ['ryuchi', 'dney']) {
    const f = { ch: ALL[id], face: -1, state: 'backdash', sf: SYS.BACKDASH.frames - 1 };
    evadeView(f);
    Object.assign(f, { state: 'idle', sf: 0 });
    assert.equal(evadeView(f).sf, SYS.BACKDASH.frames);
    assert.equal(f.state, 'idle');
    assert.equal(f.sf, 0);
    f.state = 'attack';
    assert.equal(evadeView(f), f);
    f.state = 'idle';
    assert.equal(evadeView(f), f);
  }
});

test('Franco keeps a planted shoe throughout both retreats', async () => {
  for (const pack of ['franco','franco-esquerda']) {
    const alpha = await sharp('production/sprites/final/'+pack+'/recuo.webp').extractChannel('alpha').raw().toBuffer();
    for (let sf = 0; sf < SYS.BACKDASH.frames; sf++) {
      const f = { ch: ALL.franco, sf, state: 'backdash' };
      const i = Math.floor(spriteProgress(f, animFor(f, sf)) * 12);
      assert.ok(![3,4,5].includes(i));
      for (let y = 767; y >= 0; y--) {
        const at = (y*12+i)*768;
        if (!alpha.subarray(at,at+768).some(a=>a>=120)) continue;
        assert.equal(y + retreatOffset(pack,i,768), 700);
        break;
      }
    }
  }
});

test('new M’Dep cycles keep all limbs inside their cell and ship matching motion previews', async () => {
  for (const [action, count] of Object.entries({ andar:10, 'andar-tras':10, correr:8, recuo:8 })) {
    const base = 'production/sprites/final/mdep/';
    const webp = await readFile(base+action+'.webp');
    const preview = await createMotionPreview(webp);
    assert.equal(preview.frames, count);
    assert.ok(preview.bytes.equals(await readFile(base+'__first-'+action+'.webp')));
    const alpha = await sharp(webp).extractChannel('alpha').raw().toBuffer();
    for (let i = 0; i < count; i++) {
      let bottom = -1, top = 768;
      for (let y = 0; y < 768; y++) {
        const at = (y * count + i) * 768;
        assert.equal(alpha[at] + alpha[at+767], 0);
        if (alpha.subarray(at,at+768).some(a=>a>96)) { bottom = y; top = Math.min(top,y); }
      }
      assert.ok(Math.abs(bottom - 700) <= 3);
      assert.ok(bottom - top >= 460 && bottom - top <= 570);
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../helpers/inert-app.js';
import { fight, run } from './helpers.js';
import { createApp } from '../../src/ui/app.js';
import { createDevices, pollPad } from '../../src/ui/devices.js';
import { syncControllerRecovery } from '../../src/ui/controller-recovery.js';
import { step } from '../../src/core/match.js';
import { applyHit } from '../../src/core/combat.js';
import { demon } from '../../src/data/characters/djabo.js';
import { HEROES } from '../../src/data/characters/index.js';
import { SYS } from '../../src/data/system.js';
import { createRunAt, chapterCompletionMessage, saveCleared, loadProgress } from '../../src/ui/story.js';
import { pwrap } from '../../src/render/retro-ui.js';

const replace = (t, key, value) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
};
const pad = (index, id, buttons = []) => ({ index, id, connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i), value: +buttons.includes(i) })) });
const descendants = node => [node, ...(node.children || []).flatMap(descendants)];

test('SN-01: an app starts and reopens campaign progress with a denied storage getter', t => {
  setup(t);
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('Denied', 'SecurityError'); } });
  // Node22 runs after hooks FIFO; restore this getter before the fixture teardown.
  try {
    const app = createApp(document.createElement('canvas'), createDevices(window));
    assert.equal(app.screen, 'title');
    saveCleared(createRunAt('dney', 0));
    app.hero = HEROES.findIndex(h => h.id === 'dney'); app.startStory();
    assert.equal(loadProgress().dney, 1); assert.equal(app.story.chapter, 1);
    app.render(0);
    assert.ok(descendants(document.body).some(n => n.textContent?.includes('Progresso somente nesta aba')));
  } finally { Object.defineProperty(globalThis, 'localStorage', prior); }
});

for (const bossSide of [0, 1]) test(`SN-04: transforming on the final frame cannot reverse time-up victory (boss side ${bossSide})`, () => {
  const result = transform => {
    const st = fight(...(bossSide ? ['dney', 'djabo'] : ['djabo', 'dney']), 500);
    const hero = st.f[1 - bossSide], boss = st.f[bossSide];
    st.timer = 1; hero.hp = hero.maxHp * .6; boss.hp = boss.maxHp * .01;
    if (transform) {
      const m = hero.ch.moves['5L'];
      applyHit(st, hero, boss, { ...m.hits[0], dmg: 99999 }, { type: 'move', m });
      assert.equal(boss.ch.form, 2);
    }
    step(st); return st;
  };
  assert.equal(result(false).roundWinner, 1 - bossSide);
  assert.equal(result(true).roundWinner, 1 - bossSide);
});

test('SN-04: time-up counts the remaining bar and ordinary fighters keep their health comparison', () => {
  const first = fight('dney', 'djabo', 500); first.timer = 1;
  first.f[0].hp *= .4; first.f[1].hp *= .01; step(first);
  assert.equal(first.roundWinner, 1, 'the unspent second bar counts');
  const second = fight('dney', 'djabo', 500); second.timer = 1;
  second.f[0].hp *= .5; second.f[1].ch = demon; second.f[1].hp *= .8; step(second);
  assert.equal(second.roundWinner, 0, '80% of the final bar is 40% of the round');
  const ordinary = fight('dney', 'belga', 500); ordinary.timer = 1;
  ordinary.f[0].hp *= .5; ordinary.f[1].hp *= .6; step(ordinary);
  assert.equal(ordinary.roundWinner, 1);
  const tie = fight('djabo', 'djabo', 500); tie.timer = 1;
  step(tie); assert.equal(tie.roundWinner, null); assert.deepEqual(tie.f.map(f => f.rounds), [1, 1]);
});

test('SN-04: second-form KO, simultaneous KO and round reset preserve existing outcomes', () => {
  const st = fight('dney', 'djabo', 500), boss = st.f[1]; boss.ch = demon; boss.hp = 0;
  step(st); assert.equal(st.roundWinner, 0); run(st, SYS.KO_FRAMES);
  assert.equal(st.round, 2); assert.equal(st.f[1].ch.form, 1);
  assert.equal(st.f[1].ch.timeoutHealth(st.f[1]), 1);
  assert.equal(st.timer, SYS.ROUND_SECONDS * SYS.FPS);
  const simultaneous = fight('dney', 'djabo', 500); simultaneous.timer = 1;
  simultaneous.f[1].ch = demon; simultaneous.f.forEach(f => { f.hp = 0; });
  step(simultaneous); assert.equal(simultaneous.roundWinner, null);
  assert.deepEqual(simultaneous.f.map(f => f.rounds), [1, 1]);
});

test('SN-05: the native touch/accessibility menu announces all eight endings and the next intermediate stop', t => {
  const { app } = setup(t);
  app.screen = 'storyMap';
  for (const hero of HEROES) {
    app.story = createRunAt(hero.id, 6, 7); app.story.cleared = true; app.render(0);
    const message = chapterCompletionMessage(app.story);
    assert.match(message, /TURNÊ COMPLETA.*FINAL LIBERADO EM FINAIS E CENAS/);
    assert.ok(descendants(document.body).some(n => n.textContent === message));
    assert.ok(pwrap(message, 1800, 3).length <= 2, 'canvas can show the whole completion message');
  }
  app.story = createRunAt('dney', 0, 1); app.story.cleared = true; app.render(0);
  const message = chapterCompletionMessage(app.story);
  assert.match(message, /PRÓXIMA PARADA.*CHUPETINHA/);
  assert.ok(descendants(document.body).some(n => n.textContent === message));
  app.story.cleared = false; app.render(0);
  assert.equal(chapterCompletionMessage(app.story), '');
  assert.ok(descendants(document.body).some(n => n.textContent?.includes('Próximo confronto: CAPETA ZANETA')));
});

for (const mode of ['versus', 'vs2']) test(`SN-06: a held button on a same-index replacement cannot confirm or resume (${mode})`, t => {
  const { app, devices } = setup(t); let pads = [pad(0, 'Original'), pad(1, 'Other player')];
  replace(t, 'navigator', { getGamepads: () => pads }); pollPad(devices);
  app.mode = mode; app.foe = HEROES[1]; app.slots = [0, 1]; app.p1src = 0; app.startFight(); app.st.phase = 'fight';
  const frame = app.st.frame;
  pads = [pad(0, 'Replacement', [0, 2, 9]), pads[1]]; pollPad(devices); app.tick();
  assert.equal(devices.pads[0].id, 'Replacement'); assert.equal(app.paused, true);
  assert.equal(app.st.frame, frame); assert.equal(app.missingControllers.length, 1);
  if (mode === 'vs2') assert.equal(app.slots[1], 1);
  pollPad(devices); app.tick(); assert.equal(app.missingControllers.length, 1);
  pads[0] = pad(0, 'Replacement'); pollPad(devices); app.tick();
  pads[0] = pad(0, 'Replacement', [0]); pollPad(devices); app.tick();
  assert.equal(app.missingControllers.length, 0); assert.equal(app.paused, true);
  assert.equal(app.st.frame, frame);
  pads[0] = pad(0, 'Replacement'); pollPad(devices); app.tick();
  pads[0] = pad(0, 'Replacement', [9]); pollPad(devices); app.tick();
  assert.equal(app.paused, false);
});

test('SN-03/SN-06: same-model reconnect events between polls still pause and discard the reconnect press', t => {
  const listeners = new Map();
  const devices = createDevices({ addEventListener: (name, fn) => listeners.set(name, fn) });
  let pads = [pad(0, 'Same model')]; replace(t, 'navigator', { getGamepads: () => pads }); pollPad(devices);
  const app = { screen: 'fight', mode: 'versus', p1src: 0, paused: false };
  listeners.get('gamepaddisconnected')({ gamepad: pads[0] });
  pads = [pad(0, 'Same model', [9])]; pollPad(devices); syncControllerRecovery(app, devices);
  assert.equal(app.paused, true); assert.equal(app.missingControllers.length, 0);
  assert.deepEqual(devices.pressed, {}); assert.deepEqual(devices.pads[0].pressed, {});
});

test('SN-06: replacing an unassigned control never interrupts the keyboard player', t => {
  const { app, devices } = setup(t); let pads = [pad(3, 'Unused')];
  replace(t, 'navigator', { getGamepads: () => pads }); pollPad(devices);
  app.mode = 'training'; app.foe = HEROES[1]; app.p1src = 'kb'; app.startFight(); app.st.phase = 'fight';
  pads = [pad(3, 'Unused replacement', [0, 9])]; pollPad(devices); app.tick();
  assert.equal(app.paused, false); assert.equal(app.p1src, 'kb');
});

test('SN-06: a same-index substitution during VS remains pending until the first fight tick', t => {
  const { app, devices } = setup(t); let pads = [pad(0, 'Original')];
  replace(t, 'navigator', { getGamepads: () => pads }); pollPad(devices);
  app.mode = 'vs2'; app.slots = [0, 'kb']; app.screen = 'vs';
  pads = [pad(0, 'Replacement')]; pollPad(devices); app.tick(); app.tick();
  app.startFight(); const frame = app.st.frame; app.tick();
  assert.equal(app.paused, true); assert.equal(app.st.frame, frame);
  assert.equal(app.missingControllers.length, 1); assert.equal(app.slots[1], 'kb');
});

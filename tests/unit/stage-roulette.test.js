import test from 'node:test';
import assert from 'node:assert/strict';
import { createStageRoll, advanceStageRoll } from '../../src/ui/stage-roulette.js';
import { setup } from '../helpers/inert-app.js';
import { STAGES } from '../../src/data/stages.js';
const press = (app, devices, key = 'ok') => { devices.pressed[key] = true; app.tick(); };

test('every sampled result visits all selectable maps and lands within 0.8 seconds', () => {
  for (let target = 0; target < STAGES.length; target++) {
    let draws = 0;
    const roll = createStageRoll(STAGES.length, () => { draws++; return (target + .5) / STAGES.length; });
    const seen = new Set([roll.index]);
    while (!advanceStageRoll(roll)) { seen.add(roll.index); assert.ok(roll.tick < 48); }
    assert.equal(draws, 1); assert.equal(seen.size, STAGES.length);
    assert.equal(roll.index, target); assert.equal(roll.target, target);
  }
});

test('confirmation spam cannot reroll; cancellation returns to random without starting a fight', t => {
  const { app, devices } = setup(t);
  Object.assign(app, { mode: 'training', screen: 'selectStage', stageCur: STAGES.length });
  press(app, devices); const roll = app.stageRoll;
  assert.ok(roll); assert.equal(app.screen, 'selectStage');
  for (let i = 0; i < 10; i++) { press(app, devices); assert.equal(app.stageRoll, roll); }
  press(app, devices, 'back'); assert.equal(app.stageRoll, null);
  assert.equal(app.screen, 'selectStage'); assert.equal(app.stageCur, STAGES.length);
});

test('reduced effects chooses immediately; normal roll preserves result on entering VS', t => {
  const { app, devices } = setup(t);
  Object.assign(app, { mode: 'training', screen: 'selectStage', stageCur: STAGES.length });
  app.pickFoe(); app.preferences.reducedEffects = true;
  press(app, devices); assert.equal(app.screen, 'vs'); assert.ok(STAGES.some(s => s.id === app.stageId));
  Object.assign(app, { screen: 'selectStage', stageCur: STAGES.length }); app.preferences.reducedEffects = false;
  press(app, devices); const target = app.stageRoll.target;
  for (let i = 0; i < 48 && app.screen === 'selectStage'; i++) app.tick();
  assert.equal(app.screen, 'vs'); assert.equal(app.stageId, STAGES[target].id);
});

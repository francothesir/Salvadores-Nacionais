import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BELGA_TEMPO, createFighterAudioCues, replacesCombatCue } from '../../src/ui/fighter-audio-cues.js';
import { HEROES } from '../../src/data/characters/index.js';
import { createMatch, step } from '../../src/core/match.js';
import { EMPTY_INPUT } from '../../src/core/input.js';

const [majis, belga] = ['majis', 'belga'].map(id => HEROES.find(hero => hero.id === id));
const withInput = extra => ({ ...EMPTY_INPUT, ...extra });
const cueIds = (cues, match) => cues(match).map(cue => cue.clip);

function practice(chars) {
  const st = createMatch({ chars, seed: 1, training: true });
  const cues = createFighterAudioCues();
  st.phase = 'fight';
  cues(st);
  return { st, cues };
}

test('Riff plays at each launch, tremor cues follow hits and the third grounded point stuns', () => {
  const { st, cues } = practice([majis, belga]);
  for (const expected of ['tremor-one', 'tremor-two', 'tremor-lock']) {
    const heard = [];
    for (let n = 0; n < 80; n++) {
      step(st, n ? EMPTY_INPUT : withInput({ S: 1 }));
      const frame = cueIds(cues, st);
      if (frame.includes('majis-riff')) assert.ok(st.events.some(e => e.t === 'spawn' && e.kind === 'note'));
      heard.push(...frame);
    }
    assert.deepEqual(heard.filter(id => !id.startsWith('belga-')), ['majis-riff', expected]);
  }
  assert.equal(st.f[1].status.frost, 0);
});

test('Power Chord marks the active swing even when it misses, and a blocked Riff does not add Tremor', () => {
  const { st, cues } = practice([majis, belga]);
  let sounds = [];
  st.f[0].x = 750;
  st.f[1].x = 1600;
  for (let n = 0; n < 60; n++) {
    step(st, n === 0 ? withInput({ x: 1, S: 1 }) : EMPTY_INPUT);
    sounds.push(...cueIds(cues, st));
  }
  assert.deepEqual(sounds, ['majis-power']);
  sounds = [];
  st.f[0].x = 1050;
  st.f[1].x = 1590;
  for (let n = 0; n < 64; n++) {
    step(st, n === 0 ? withInput({ S: 1 }) : EMPTY_INPUT, withInput({ G: 1 }));
    sounds.push(...cueIds(cues, st));
  }
  assert.deepEqual(sounds, ['majis-riff']);
  assert.ok(replacesCombatCue({ t: 'move', key: '6S' }, st.f[0]));
  assert.equal(replacesCombatCue({ t: 'move', key: '5H' }, st.f[0]), false);
});

test('Belga uses a single tempo pulse in a mirror, accelerates with BPM and resets without a scratch', () => {
  const { st, cues } = practice([belga, belga]);
  function pulseCount(level) {
    st.f[0].res.bpm = level;
    st.f[1].res.bpm = level;
    const ids = [];
    for (let n = 0; n < 600; n++) ids.push(...cueIds(cues, st));
    return ids.filter(id => id === 'belga-kick' || id === 'belga-snare').length;
  }
  const slow = pulseCount(1), fast = pulseCount(4);
  assert.ok(Math.abs(slow - BELGA_TEMPO[1] / 6) < 1);
  assert.ok(Math.abs(fast - BELGA_TEMPO[4] / 6) < 1);
  assert.ok(fast > slow);
  st.f[0].res.bpm = 2;
  st.events = [{ t: 'hit', side: 1 }];
  assert.ok(cueIds(cues, st).includes('belga-drop'));
  st.f[0].res.bpm = 0;
  st.events = [{ t: 'trainingReset' }];
  assert.deepEqual(cueIds(cues, st), []);
});

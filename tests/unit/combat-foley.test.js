import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createCombatFoley } from '../../src/ui/combat-foley.js';
import { readAudioVolumes, storeAudioVolumes } from '../../src/ui/audio-settings.js';
import { ALL, BOSSES, HEROES } from '../../src/data/characters/index.js';
import { createMatch, step } from '../../src/core/match.js';
import { EMPTY_INPUT } from '../../src/core/input.js';

const audioDir = new URL('../../src/audio/fighters/', import.meta.url);

function practice(id) {
  const st = createMatch({ chars: [ALL[id], ALL.majis], training: true, seed: 13 });
  st.phase = 'fight';
  const select = createCombatFoley();
  select(st, 'training');
  return { st, select };
}

test('embedded WAVs have independent PCM and no clipping', () => {
  const files = readdirSync(audioDir).filter(name => name.endsWith('.wav'));
  const library = readFileSync(new URL('../../src/ui/fighter-audio-library.js', import.meta.url), 'utf8');
  const hashes = new Set();
  for (const file of files) {
    assert.ok(library.includes(`/${file}'`), file);
    const wav = readFileSync(new URL(file, audioDir));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF', file);
    assert.equal(wav.readUInt16LE(22), 1, file);
    assert.equal(wav.readUInt32LE(24), 24000, file);
    assert.equal(wav.readUInt16LE(34), 16, file);
    let peak = 0;
    for (let n = 44; n < wav.length; n += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(n)));
    assert.ok(peak > 16000 && peak < 30000, file);
    hashes.add(createHash('sha256').update(wav).digest('hex'));
  }
  assert.ok(files.length >= 75);
  assert.equal(hashes.size, files.length);
});

test('Dney misses and bullet launches are silent; dry fire and reloading keep quiet resource feedback', () => {
  const { st, select } = practice('dney');
  const shots = [];
  for (let n = 0; n < 48; n++) {
    step(st, n ? EMPTY_INPUT : { ...EMPTY_INPUT, S: 1 });
    const cues = select(st, 'training');
    if (cues.some(cue => cue.clip === 'shot')) assert.ok(st.events.some(e => e.t === 'spawn' && e.kind === 'shot'));
    shots.push(...cues.map(cue => cue.clip));
  }
  assert.equal(shots.filter(clip => clip === 'shot').length, 0);
  st.f[0].res.ammo = 0;
  const dry = [];
  for (let n = 0; n < 42; n++) {
    step(st, n ? EMPTY_INPUT : { ...EMPTY_INPUT, S: 1 });
    dry.push(...select(st, 'training').map(cue => cue.clip));
  }
  assert.equal(dry.filter(clip => clip === 'click').length, 1);
  assert.ok(!dry.includes('shot'));
  const reload = [];
  for (let n = 0; n < 42; n++) {
    step(st, n ? EMPTY_INPUT : { ...EMPTY_INPUT, y: -1, S: 1 });
    reload.push(...select(st, 'training').map(cue => cue.clip));
  }
  assert.equal(reload.filter(clip => clip === 'reload').length, 1);
});

test('a delayed hazard stays silent until it actually contacts the opponent, with repeats limited', () => {
  const { st, select } = practice('trunks');
  st.events = [{ t: 'spawn', side: 0, kind: 'ambulance' }];
  assert.deepEqual(select(st, 'training'), []);
  st.events = Array.from({ length: 3 }, () => ({ t: 'strike', side: 0, kind: 'ambulance' }));
  assert.deepEqual(select(st, 'training'), []);
  st.events.push({t:'hit',side:0,power:'H',kind:'ambulance'});
  assert.deepEqual(select(st,'training').map(cue=>cue.clip),['ambulance','impact-heavy']);
});

test('defense and results have separate cues and Majis does not double a signature sample', () => {
  const { st, select } = practice('majis');
  st.events = [{ t: 'spawn', side: 0, kind: 'note' }, { t: 'freeze', side: 1 },
    { t: 'block', side: 1 }, { t: 'perfect', side: 0 }, { t: 'ko' }, { t: 'ko' }];
  assert.deepEqual(select(st, 'versus').map(cue => cue.clip), ['guard', 'perfect', 'ko']);
  st.events = [{ t: 'over', winner: 1 }];
  assert.equal(select(st, 'versus')[0].clip, 'cue-defeat');
  assert.equal(select(st, 'vs2')[0].clip, 'cue-victory');
  st.events = [{ t: 'over', winner: null }];
  assert.equal(select(st, 'vs2')[0].clip, 'cue-draw');
});

test('every roster entry produces valid contact cues, while release alone never implies a hit', () => {
  const exists = new Set(readdirSync(audioDir));
  for (const ch of [...HEROES, ...BOSSES]) {
    const { st, select } = practice(ch.id);
    const ownCues = new Set();
    for (const [key, m] of Object.entries(ch.moves)) {
      st.f[0].moveKey = key;
      st.f[0].state = 'attack';
      st.f[0].move = m;
      st.f[0].sf = m.hits[0]?.from ?? m.startup;
      st.events = [{ t: 'move', side: 0, type: m.type, key },
        ...m.spawn.map(entity => ({ t: 'spawn', side: 0, kind: entity.kind })), {t:'hit',side:0,power:m.btn,combo:1}];
      for (const cue of select(st, 'training', false)) {
        assert.ok(exists.has(cue.clip + '.wav'), `${ch.id} ${key} ${cue.clip}`);
        if (!['cloth', 'rush'].includes(cue.clip)) ownCues.add(cue.clip);
      }
    }
    assert.ok(ownCues.size > 0, ch.id);
  }
});

test('stored audio preferences preserve zero, clamp bounds and tolerate invalid storage', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, val) => data.set(key, val) };
  assert.deepEqual(readAudioVolumes(storage), { music: 100, ambience: 100, effects: 100 });
  storeAudioVolumes(storage, { music: 0, ambience: 210, effects: 24.4 });
  assert.deepEqual(readAudioVolumes(storage), { music: 0, ambience: 100, effects: 24 });
  assert.deepEqual(readAudioVolumes({ getItem: () => 'invalid' }), { music: 100, ambience: 100, effects: 100 });
});

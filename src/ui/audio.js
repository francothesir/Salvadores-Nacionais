import { createFighterAudioCues } from './fighter-audio-cues.js';
import { fighterAudioBuffer, fighterAudioReady, playFighterCue, setFighterAudioGain, stopFighterAudio, warmFighterAudio } from './fighter-audio-player.js';

import { createCombatFoley } from './combat-foley.js';
import { AUDIO_CHANNELS, readAudioVolumes, storeAudioVolumes } from './audio-settings.js';
import { createSoundtrackPlayer } from './soundtrack.js';

const fighterCues = createFighterAudioCues();
const foleyCues = createCombatFoley();
export const COMBAT_EFFECT_GAIN = .22;
function getStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}
const levels = readAudioVolumes(getStorage());
const soundtrack = createSoundtrackPlayer({ context: ctx, onChange: () => { stageGain(); menuGain(); } });
export function configureSoundtrack(tracks) { soundtrack.configure(tracks); }
export function selectSoundtrack(selection, options) { soundtrack.select(selection, options); }
export function setSoundtrackActive(active) { soundtrack.setActive(active); }
export function soundtrackStatus() { return soundtrack.status(); }

export function audioVolume(id) { return levels[id]; }
export function adjustAudioVolume(id, delta) {
  if (!AUDIO_CHANNELS.some(([channel]) => channel === id) || !Number.isFinite(delta)) return;
  levels[id] = Math.max(0, Math.min(100, Math.round(levels[id] + delta)));
  storeAudioVolumes(getStorage(), levels);
  setFighterAudioGain(levels.effects / 100);
  soundtrack.setMix({ muted, volume: levels.music / 100 });
  stageGain();
  menuGain();
}

/** Sampled effects and stage music/ambience, unlocked by a gesture. */
let AC = null;
let muted = false;
const packs = new Map(), cache = new Map();
const stage = { id: 'belem', buffers: new Map(), master: null, music: null, ambience: null, active: false, gesture: false, started: false, errors: [], nodes: [], token: 0, loading: null, attempted: false };
const menu = { active: false, source: null, gain: null };
let listening = false;

function menuGain() {
  if (!menu.gain || !AC) return;
  const audible = menu.active && !stage.active && !soundtrack.status().active && !muted && !globalThis.document?.hidden;
  menu.gain.gain.setTargetAtTime(audible ? .17 * levels.music / 100 : 0, AC.currentTime, .03);
}

function startMenuAudio() {
  if (!menu.active || stage.active || muted || !AC || !stage.gesture || menu.source) return;
  const buffer = fighterAudioBuffer('title-bed');
  if (!buffer) return;
  menu.source = AC.createBufferSource();
  menu.gain = AC.createGain();
  menu.gain.gain.value = 0;
  menu.source.buffer = buffer;
  menu.source.loop = true;
  menu.source.connect(menu.gain).connect(AC.destination);
  menu.source.start();
  menuGain();
}

export function setMenuAudioActive(active) {
  if (menu.active === active) return;
  menu.active = active;
  startMenuAudio();
  menuGain();
}
function stageGain() {
  const audible = stage.active && !muted && !(typeof document !== 'undefined' && document.hidden);
  if (!stage.master || !AC) return;
  for (const [channel, output] of [['music', stage.music], ['ambience', stage.ambience]]) {
    const replaced = channel === 'music' && soundtrack.status().active && soundtrack.status().available;
    output.gain.setTargetAtTime(replaced ? 0 : levels[channel] / 100, AC.currentTime, .025);
  }
  stage.master.gain.setTargetAtTime(audible ? .6 : 0, AC.currentTime, .025);
}
function startStageAudio() {
  if (stage.started || !stage.gesture || !stage.active || muted || !stage.buffers.size) return;
  const a = ctx(); if (!a) return;
  stage.master = a.createGain(); stage.master.gain.value = 0; stage.master.connect(a.destination);
  stage.music = a.createGain();
  stage.ambience = a.createGain();
  stage.music.gain.value = levels.music / 100;
  stage.ambience.gain.value = levels.ambience / 100;
  stage.music.connect(stage.master);
  stage.ambience.connect(stage.master);
  const play = (id, when, loop, volume) => {
    const buffer = stage.buffers.get(id); if (!buffer) return;
    const node = a.createBufferSource(), gain = a.createGain(); node.buffer = buffer; node.loop = loop; gain.gain.value = volume; node.connect(gain).connect(id.startsWith('trilha-') ? stage.music : stage.ambience); node.start(when); stage.nodes.push(node);
  };
  const at = a.currentTime + .05, intro = stage.buffers.get('trilha-intro');
  play('trilha-intro', at, false, .65); play('trilha-loop', at + (intro?.duration ?? 0), true, .65);
  for (const id of [...stage.buffers.keys()].filter(id => !id.startsWith('trilha-'))) play(id, at, true, .5);
  stage.started = true; stageGain();
}
async function loadCurrentAudio() {
  if (!stage.gesture || stage.loading || stage.attempted) return;
  const pack = packs.get(stage.id), a = ctx(); if (!pack || !a) return;
  stage.attempted = true;
  if (cache.has(stage.id)) { stage.buffers = cache.get(stage.id); startStageAudio(); return; }
  const token = stage.token, id = stage.id, buffers = new Map(), errors = [];
  stage.loading = Promise.all(Object.entries(pack.assets).filter(([, v]) => v.kind === 'audio').map(async ([key, v]) => {
    try { const response = await fetch(v.url); if (!response.ok) throw Error(response.status); buffers.set(key, await a.decodeAudioData(await response.arrayBuffer())); } catch { errors.push(key); }
  }));
  await stage.loading;
  if (!errors.length) cache.set(id, buffers);
  if (token !== stage.token) return;
  stage.loading = null; stage.buffers = buffers; stage.errors = errors; startStageAudio();
}
export function unlockAudio() {
  if (stage.gesture) return;
  stage.gesture = true;
  warmAudio();
  soundtrack.setMix({ muted, volume: levels.music / 100 });
  soundtrack.unlock();
  void loadCurrentAudio();
  startStageAudio();
}
export function configureStageAudio(pack, id = 'belem') {
  packs.set(id, pack);
  if (listening) return; listening = true;
  const unlock = () => {
    stage.gesture = true;
    warmAudio();
    soundtrack.setMix({ muted, volume: levels.music / 100 });
    soundtrack.unlock();
    void loadCurrentAudio();
    startStageAudio();
  };
  window.addEventListener('pointerdown', unlock, { passive: true }); window.addEventListener('keydown', unlock);
  window.addEventListener('gamepadconnected', unlock);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopFighterAudio();
    soundtrack.visibilityChanged();
    stageGain();
    menuGain();
  });
}
function stopStageSources() {
  for (const node of stage.nodes) { try { node.stop(); } catch { /* ended intro */ } node.disconnect(); }
  stage.music?.disconnect(); stage.ambience?.disconnect(); stage.master?.disconnect();
  stage.music = stage.ambience = stage.master = null; stage.nodes = []; stage.started = false;
}
function retryStageAudio() {
  if (!stage.errors.length || stage.loading) return;
  // Retry only on a deliberate resume/unmute, never on every combat key.
  // Rebuild the whole partial graph once so recovered layers cannot double up.
  stopStageSources(); stage.buffers = new Map(); stage.attempted = false;
}
export function selectStageAudio(id) {
  if (stage.id === id) return;
  stopStageSources();
  stage.id = id; stage.token++; stage.loading = null; stage.attempted = false; stage.errors = []; stage.buffers = new Map();
  void loadCurrentAudio();
}
export function setStageAudioActive(active) {
  if (stage.active === active) return;
  stage.active = active;
  if (active) { retryStageAudio(); void loadCurrentAudio(); }
  else stopFighterAudio();
  startStageAudio();
  stageGain();
  menuGain();
}
export function stageAudioStatus() { return { stage: stage.id, available: packs.has(stage.id), active: stage.active, muted, started: stage.started, decoded: stage.buffers.size, gain: stage.master?.gain.value ?? 0, musicGain: stage.music?.gain.value ?? 0, ambienceGain: stage.ambience?.gain.value ?? 0, menuGain: menu.gain?.gain.value ?? 0, errors: [...stage.errors] }; }

let resuming = null;
function ctx() {
  if (muted || typeof window === 'undefined') return null;
  try {
    AC ??= new (window.AudioContext || window.webkitAudioContext)();
    // Sem gesto do jogador o contexto fica suspenso: tentar retomar a cada som
    // custava até 160 ms por quadro. Uma tentativa por vez basta.
    if (AC.state === 'suspended' && !resuming) resuming = AC.resume().catch(() => {}).finally(() => { resuming = null; });
    return AC;
  } catch {
    return null;
  }
}

function menuCue(clip, gain) {
  if (muted || globalThis.document?.hidden) return;
  warmAudio();
  playFighterCue({ clip, gain });
}

export const sfx = {
  menu: () => menuCue('ui-tick', .055),
  ok: () => menuCue('ui-ok', .075),
  isMuted: () => muted,
  toggleMute: () => {
    muted = !muted;
    if (muted) stopFighterAudio();
    else { retryStageAudio(); warmAudio(); void loadCurrentAudio(); startStageAudio(); }
    soundtrack.setMix({ muted, volume: levels.music / 100 });
    if (!muted) soundtrack.retry();
    stageGain();
    menuGain();
    return muted;
  },
};

export function warmAudio() {
  setFighterAudioGain(levels.effects / 100);
  const assets = warmFighterAudio(ctx());
  if (assets && !menu.source && menu.active) void assets.then(startMenuAudio);
}

export function audioEvents(st, mode) {
  const signature = fighterCues(st);
  const common = foleyCues(st, mode, fighterAudioReady());
  if (muted || globalThis.document?.hidden) return;
  const contacts = st.events.filter(e => e.t === 'hit');
  soundtrack.duck(contacts.some(e => e.super) ? [...contacts, { t: 'super' }] : contacts, levels.effects / 100);
  if (st.events.some(e => e.t === 'trainingReset')) stopFighterAudio();
  // Combat sits below the approved music mix; menu feedback keeps its own level.
  for (const cue of common) playFighterCue({ ...cue, gain: cue.gain * COMBAT_EFFECT_GAIN });
  for (const cue of signature) playFighterCue({ ...cue, gain: cue.gain * COMBAT_EFFECT_GAIN });
}

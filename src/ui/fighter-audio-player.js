const VOICE_LIMIT = 6;
let context, bus, loading, effectsGain = 1;
let clips = {};

export function configureFighterAudio(library) { clips = library; }
const buffers = new Map(), voices = new Set();
const retiringVoices = new Set();
let played = 0, lastCue = null;
const errors = [], counts = new Map();

export function warmFighterAudio(a) {
  if (!a || loading) return loading;
  context = a;
  bus = a.createGain();
  bus.gain.value = effectsGain;
  const limiter = a.createDynamicsCompressor();
  limiter.threshold.value = -16;
  limiter.knee.value = 10;
  limiter.ratio.value = 4;
  limiter.attack.value = .003;
  limiter.release.value = .09;
  bus.connect(limiter).connect(a.destination);
  loading = Promise.all(Object.entries(clips).map(async ([id, url]) => {
    try {
      // Build embeds the WAV bytes. Decoding never waits for a request mid-match.
      const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), byte => byte.charCodeAt(0));
      buffers.set(id, await a.decodeAudioData(bytes.buffer));
    } catch { errors.push(id); }
  }));
  return loading;
}

export function fighterAudioBuffer(id) { return buffers.get(id); }

export function fighterAudioReady() {
  return buffers.size > 0 && buffers.size === Object.keys(clips).length;
}

export function setFighterAudioGain(value) {
  effectsGain = value;
  if (bus) bus.gain.setTargetAtTime(value, context.currentTime, .025);
}

function stopVoice(voice) {
  const active = voices.delete(voice), retiring = retiringVoices.delete(voice);
  if (!active && !retiring) return;
  voice.source.stop();
  voice.source.disconnect();
  voice.gain.disconnect();
  voice.pan?.disconnect();
}

function fadeContact(voice) {
  if (!voices.delete(voice)) return;
  retiringVoices.add(voice);
  voice.gain.gain.cancelScheduledValues(context.currentTime);
  voice.gain.gain.setTargetAtTime(0, context.currentTime, .002);
  voice.source.stop(context.currentTime + .008);
}

export function stopFighterAudio() {
  for (const voice of voices) stopVoice(voice);
  for (const voice of retiringVoices) stopVoice(voice);
}

export function playFighterCue(cue) {
  if (!effectsGain || !context || context.state !== 'running' || !buffers.has(cue.clip)) return;
  const contact = cue.clip.startsWith('impact-') || cue.clip === 'guard';
  // Dry contact tails are short; keep at most two, so projectile bursts and
  // rapid strings cannot pile up a wall of identical impacts.
  const contacts = [...voices].filter(v => v.contact);
  if (contact && contacts.length >= 2) fadeContact(contacts[0]);
  if (voices.size >= VOICE_LIMIT) stopVoice(voices.values().next().value);
  const source = context.createBufferSource();
  const gain = context.createGain();
  const pan = context.createStereoPanner?.();
  source.buffer = buffers.get(cue.clip);
  source.playbackRate.value = cue.rate ?? 1;
  gain.gain.value = cue.gain;
  source.connect(gain);
  if (pan) {
    pan.pan.value = cue.side === 0 ? -.18 : cue.side === 1 ? .18 : 0;
    gain.connect(pan).connect(bus);
  } else gain.connect(bus);
  const voice = { source, gain, pan, contact };
  voices.add(voice);
  source.onended = () => {
    const active = voices.delete(voice), retiring = retiringVoices.delete(voice);
    if (!active && !retiring) return;
    source.disconnect();
    gain.disconnect();
    pan?.disconnect();
  };
  source.start();
  played++;
  lastCue = cue.clip;
  counts.set(cue.clip, (counts.get(cue.clip) || 0) + 1);
}

export function fighterAudioStatus() {
  return { ready: fighterAudioReady(), decoded: buffers.size, active: voices.size, played, lastCue, counts: Object.fromEntries(counts), errors: [...errors] };
}

// Ordered per artist: adding a track here and to production/music is enough.
export const CHARACTER_TRACKS = {
  mdep: ['controle'], dney: ['money-talk'], belga: ['milagre'],
  majis: ['7x7', 'bpp'], ryuchi: ['traje-novo', 'fala-pra-mim'],
  chapuh: ['interfere'], trunks: ['on-the-radar', 'terapia'],
  franco: ['fujifilm'], cica: ['ser-a-cica'],
};

export function createSoundtrackQueue({ mode, hero, opponent }, random = Math.random) {
  let owners = [...new Set([hero, ...(['versus', 'vs2'].includes(mode) ? [opponent] : [])])]
    .filter(id => CHARACTER_TRACKS[id]?.length);
  if (owners.length === 2 && random() >= .5) owners.reverse();
  const indices = new Map();
  let turn = 0;
  return () => {
    if (!owners.length) return null;
    const owner = owners[turn++ % owners.length], tracks = CHARACTER_TRACKS[owner];
    const index = indices.get(owner) || 0;
    indices.set(owner, index + 1);
    return { id: tracks[index % tracks.length], owner };
  };
}

export const SOUNDTRACK_GAIN = .56;
export function soundtrackDuck(events) {
  if (events.some(e => e.t === 'super')) return { gain: .48, hold: .8 };
  if (events.some(e => e.t === 'hit' && ['H', 'S', 'X'].includes(e.power))) return { gain: .74, hold: .16 };
  return null;
}

/** One streaming media element: no song is fetched/decoded by AudioBuffer. */
export function createSoundtrackPlayer({ context, createMedia = () => new Audio(), onChange = () => {}, random = Math.random }) {
  let library = {}, media, source, gain, audioContext, queue, key = '', current = null;
  let active = false, unlocked = false, muted = false, volume = 1;
  let playing = false, blocked = false, failed = false, token = 0, pending = false;
  const errors = [], rejected = new Set();
  function output() {
    return active && unlocked && !muted && volume > 0 && !globalThis.document?.hidden;
  }
  function ensure() {
    const a = context();
    if (!a || media) return !!media;
    audioContext = a;
    media = createMedia(); media.preload = 'none'; media.loop = false;
    source = a.createMediaElementSource(media); gain = a.createGain(); gain.gain.value = 0;
    source.connect(gain).connect(a.destination);
    media.addEventListener('ended', () => { playing = false; advance(); });
    media.addEventListener('error', () => {
      if (!current || rejected.has(current.id)) return;
      errors.push(current.id); rejected.add(current.id); playing = false; advance();
    });
    return true;
  }
  function resume() {
    if (!output() || !current || failed || pending || !ensure()) return;
    if (playing) return;
    const a = audioContext;
    gain.gain.cancelScheduledValues(a.currentTime);
    gain.gain.setTargetAtTime(SOUNDTRACK_GAIN * volume, a.currentTime, .045);
    const run = ++token; pending = true;
    // Called synchronously from the actual input gesture for mobile autoplay.
    Promise.resolve(media.play()).then(() => {
      if (run !== token) return;
      playing = true; blocked = false; onChange();
    }).catch(() => {
      if (run !== token) return;
      blocked = true; playing = false; onChange();
    }).finally(() => { if (run === token) pending = false; });
  }
  function sync() {
    if (!output()) {
      if (media) { ++token; pending = false; media.pause(); }
      playing = false;
      if (gain) gain.gain.setTargetAtTime(0, audioContext.currentTime, .025);
    } else resume();
    onChange();
  }
  function advance() {
    ++token; pending = false; playing = false;
    media?.pause();
    current = null;
    // Bounded failure recovery: each unavailable track tried once per session.
    const count = Object.values(CHARACTER_TRACKS).flat().length * 2;
    for (let i = 0; i < count; i++) {
      const candidate = queue?.();
      if (!candidate) break;
      if (library[candidate.id] && !rejected.has(candidate.id)) { current = candidate; break; }
    }
    failed = !current;
    if (current && unlocked && ensure()) {
      media.src = library[current.id].url;
      // Starting at zero is intentional: the Trunks intro was removed at export.
      media.load();
    }
    sync();
  }
  return {
    configure(tracks) { library = tracks || {}; },
    select(selection, { reset = false } = {}) {
      const nextKey = [selection.mode, selection.hero, ...(['versus', 'vs2'].includes(selection.mode) ? [selection.opponent] : [])].join(':');
      if (!reset && nextKey === key) return;
      key = nextKey; rejected.clear(); errors.length = 0; failed = false;
      queue = createSoundtrackQueue(selection, random); advance();
    },
    setActive(value) { if (active === value) return; active = value; sync(); },
    setMix(values) {
      const changed = muted !== values.muted || volume !== values.volume;
      muted = values.muted; volume = values.volume;
      if (changed) {
        if (gain && playing && output()) {
          gain.gain.cancelScheduledValues(audioContext.currentTime);
          gain.gain.setTargetAtTime(SOUNDTRACK_GAIN * volume, audioContext.currentTime, .045);
        }
        sync();
      }
    },
    unlock() {
      unlocked = true;
      if (current && ensure() && !media.getAttribute('src')) { media.src = library[current.id].url; media.load(); }
      sync();
    },
    visibilityChanged() { sync(); },
    retry() { if (!failed && !blocked) return; rejected.clear(); failed = false; if (!current) advance(); else sync(); },
    duck(events, effectsVolume = 1) {
      const duck = effectsVolume > 0 && soundtrackDuck(events);
      if (!duck || !gain || !playing) return;
      const a = audioContext, now = a.currentTime, base = SOUNDTRACK_GAIN * volume;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(base * duck.gain, now, .012);
      gain.gain.setTargetAtTime(base, now + duck.hold, .18);
    },
    status() { return { key, track: current?.id ?? null, owner: current?.owner ?? null, active, playing, blocked, failed, available: !!current && !failed, time: media?.currentTime ?? 0, duration: media?.duration || 0, gain: gain?.gain.value ?? 0, errors: [...errors] }; },
  };
}

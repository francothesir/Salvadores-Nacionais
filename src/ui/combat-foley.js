import { replacesCombatCue } from './fighter-audio-cues.js';

const EVENTS = {
  armor: ['armor', .40], block: ['guard', .27], parry: ['parry', .41], perfect: ['perfect', .46],
  pushblock: ['rush', .38], grab: ['grab', .31], tech: ['tech', .39], rush: ['rush', .36],
  burnout: ['burnout', .38], recover: ['recover', .27], dizzy: ['dizzy', .36], clash: ['clash', .38],
  splash: ['ink', .24], slip: ['cloth', .27], barrierDown: ['barrier', .36],
  ban: ['stamp', .38], trap: ['barrier', .36], banish: ['veto', .44], unbanish: ['recover', .28],
  dazzle: ['flash', .29], fury: ['burnout', .43], escape: ['escape', .37], shock: ['shock', .42],
  transform: ['transform', .57], live: ['phone', .34], fakeNews: ['paper', .38], emotional: ['barrier', .38],
  finale: ['camera', .37], canvas: ['ink', .33], splat: ['ink', .24],
  round: ['cue-round', .42], fight: ['cue-fight', .50], timeup: ['cue-draw', .38],
};
const SPAWNS = {
  note: 'majis-riff', ice: 'ice', vinyl: 'scratch-vinyl', mark: 'mark', dog: 'dog',
  slash: 'blade', paint: 'spray', shot: 'shot', chupeta: 'rubber', carimbo: 'stamp',
  cabine: 'barrier', dinheiro: 'paper', mala: 'suitcase', 'mala-voando': 'suitcase',
  cerca: 'barrier', capanga: 'escape', muralha: 'barrier', clone: 'paper', tuite: 'phone',
  tridente: 'trident', fogo: 'fire', ambulance: null, 'mala-caindo': null, coluna: null, 'chao-fogo': null,
};
const STRIKES = { ambulance: 'ambulance', 'mala-caindo': 'suitcase', coluna: 'fire', 'chao-fogo': 'fire', tridente: 'trident' };

// Physical motion sounds at its release. Entities with their own sound are handled on spawn.
const MOVES = {
  franco: { '5H': 'camera', '2H': 'camera', jH: 'camera', '5S': 'flash', SA3: 'flash' },
  trunks: { '5H': 'bite', jH: 'bite', '5S': 'bite', c2: 'bite' },
  ryuchi: {
    '5L': 'blade', '5LL': 'blade', '5LLL': 'blade', '5M': 'blade', '5H': 'blade', '2M': 'blade',
    '2H': 'blade', jL: 'blade', jM: 'blade', jH: 'blade', '2S': 'blade-draw', '6S': 'blade',
    '4S': 'blade', c1: 'blade', c2: 'blade', stL: 'blade', stM: 'blade-draw', stCtr: 'blade',
    stRel0: 'blade', stRel1: 'blade', stRel2: 'blade', stRel3: 'blade', SA1: 'chant', SA3: 'chant',
  },
  mdep: { '5H': 'boot', '2H': 'boot', jH: 'boot', '5S': 'boot', '6S': 'boot', c1: 'boot', SA1: 'boot', SA3: 'boot' },
  chapuh: { '5M': 'spray', '2M': 'spray', '5S': 'spray' },
  dney: { '5M': 'boot', '5H': 'boot', '2S': 'reload', click: 'click', SA3: 'laser' },
  zanata: { '5H': 'whip', '2H': 'whip', '5S': 'whip', '6S': 'whip', '2S': 'whip', SA1: 'whip', SA3: 'whip' },
  chupetinha: { '5H': 'rubber', '2H': 'whip', '6S': 'rubber', '4S': 'rubber', SA3: 'rubber' },
  pavanassi: { '5H': 'stamp', '6S': 'stamp', '2S': 'veto', SA3: 'veto' },
  fujao: { '5H': 'suitcase', '2H': 'suitcase', '6S': 'suitcase', SA3: 'suitcase' },
  'pai-fujao': { '5H': 'cane', '2H': 'cane', jH: 'cane', '5S': 'cane', '2S': 'barrier', SA3: 'cane' },
  laranjao: { '5H': 'stamp', '6S': 'veto', '2S': 'barrier', SA3: 'veto' },
  djabo: { '5H': 'cane', '6S': 'whip', '4S': 'rubber' },
  demon: { '5H': 'trident', '2H': 'trident', jH: 'trident', '4S': 'fire', SA3: 'fire' },
};

const moveSounds = f => MOVES[f?.ch.id === 'djabo' && f.ch.form === 2 ? 'demon' : f?.ch.id];

const impact = power => ({ L: ['impact-light', .28], M: ['impact-medium', .34],
  H: ['impact-heavy', .45], S: ['impact-heavy', .40], X: ['impact-heavy', .50] })[power] || ['impact-medium', .34];

export function createCombatFoley() {
  let match, previous = [];
  return (st, mode, signatureAvailable = true) => {
    const fresh = match !== st;
    if (fresh || st.events.some(e => e.t === 'trainingReset')) previous = [];
    match = st;
    const cues = [];
    const add = (clip, gain, side, rate = 1) => {
      if (clip) cues.push({ clip, gain, side, rate });
    };

    if (fresh && st.phase === 'intro' && !st.training) add('cue-round', .42);
    if (st.phase === 'fight') {
      st.f.forEach(f => {
        const fighterMoves = moveSounds(f);
        const clip = fighterMoves?.[f.moveKey];
        if (!clip || f.state !== 'attack') return;
        const before = previous[f.side];
        if (before?.sf === f.sf && before.move === f.moveKey && before.state === f.state) return;
        // Zero-hit poses use startup. Attacks use the first actual hitbox frame.
        const release = f.move.hits[0]?.from ?? f.move.startup;
        if (f.sf === release) add(clip, f.move.type === 'super' ? .43 : .30, f.side);
      });
    }
    previous = st.f.map(f => ({ sf: f.sf, move: f.moveKey, state: f.state }));

    const events = st.events;
    const surfaceSounds = new Set();
    for (const e of events) {
      const side = e.side, fighter = st.f[side];
      const majis = fighter?.ch.id === 'majis' && signatureAvailable;
      const rate = 1 + (((st.frame + (side || 0) * 3) % 7) - 3) * .019;
      if (e.t === 'hit') {
        const [clip, gain] = e.ctr && e.combo <= 1 ? ['impact-counter', .37] : impact(e.power);
        add(clip, gain * (e.combo > 3 ? .82 : 1) * (e.kind ? .80 : 1), side, rate);
      } else if (e.t === 'move') {
        if (majis && replacesCombatCue(e, fighter)) continue;
        const move = fighter?.move;
        const directSound = moveSounds(fighter)?.[e.key];
        if (!directSound && !move?.spawn?.length) add('cloth', e.type === 'normal' ? .105 : .20, side, rate);
      } else if (e.t === 'super') {
        if (!majis) add('rush', .26, side, .83);
      } else if (e.t === 'spawn' || e.t === 'strike') {
        if (majis && e.t === 'spawn' && ['note', 'ice'].includes(e.kind)) continue;
        const clip = e.t === 'spawn' ? SPAWNS[e.kind] : STRIKES[e.kind] || 'impact-heavy';
        if (!clip) continue;
        const key = `${side}:${clip}`;
        if (surfaceSounds.has(key) && e.kind !== 'shot') continue;
        surfaceSounds.add(key);
        add(clip, e.t === 'strike' ? .48 : e.kind === 'shot' ? .37 : .31, side, rate);
      } else if (e.t === 'jump' || e.t === 'land') {
        add(e.hard ? 'land-hard' : e.t === 'jump' ? 'cloth' : 'step',
          e.hard ? .36 : e.t === 'jump' ? .11 : .16, side, rate);
      } else if (e.t === 'splash' && e.kind !== 'paint') {
        add(e.kind?.startsWith('mala') ? 'suitcase' : 'step', .25, side, rate);
      } else if (e.t === 'freeze') {
        if (!signatureAvailable || st.f[1 - side]?.ch.id !== 'majis') add('ice', .35, side);
      } else if (e.t === 'ko') {
        if (!surfaceSounds.has('ko')) add('ko', .55);
        surfaceSounds.add('ko');
      } else if (e.t === 'over') {
        add(e.winner == null ? 'cue-draw' : e.winner === 0 || mode === 'vs2' ? 'cue-victory' : 'cue-defeat', .49);
      } else if (EVENTS[e.t]) {
        const [clip, gain] = EVENTS[e.t];
        if (['ink', 'flash', 'barrier'].includes(clip)) {
          const key = `${side}:${clip}`;
          if (surfaceSounds.has(key)) continue;
          surfaceSounds.add(key);
        }
        add(clip, e.t === 'live' && !e.on ? gain * .73 : gain, side, e.t === 'live' && !e.on ? .82 : 1);
      }
    }
    return cues;
  };
}

const EVENTS = {
  armor: ['armor', .28], block: ['guard', .22], parry: ['parry', .32], perfect: ['perfect', .36],
  pushblock: ['rush', .38], grab: ['grab', .31], tech: ['tech', .39], rush: ['rush', .36],
  burnout: ['burnout', .38], recover: ['recover', .27], dizzy: ['dizzy', .36], clash: ['clash', .38],
  splash: ['ink', .24], slip: ['cloth', .27], barrierDown: ['barrier', .36],
  ban: ['stamp', .38], trap: ['barrier', .36], banish: ['veto', .44], unbanish: ['recover', .28],
  dazzle: ['flash', .29], fury: ['burnout', .43], escape: ['escape', .37], shock: ['shock', .42],
  transform: ['transform', .57], live: ['phone', .34], fakeNews: ['paper', .38], emotional: ['barrier', .38],
  finale: ['camera', .37], canvas: ['ink', .33], splat: ['ink', .24],
  cicaClear: ['spray', .22],
  round: ['cue-round', .42], fight: ['cue-fight', .50], timeup: ['cue-draw', .38],
};
// Reload and empty ammunition communicate a resource, not a landed hit.
const resourceSound = f => f?.ch.id === 'dney' ? ({ '2S': 'reload', click: 'click' })[f.moveKey] : null;
const STRIKES = { ambulance: 'ambulance', 'mala-caindo': 'suitcase', coluna: 'fire', 'chao-fogo': 'fire', tridente: 'trident' };

const impact = power => ({ L: ['impact-light', .30], M: ['impact-medium', .36],
  H: ['impact-heavy', .43], S: ['impact-heavy', .38], X: ['impact-heavy', .46] })[power] || ['impact-medium', .36];
const contactWeight = e => ({ L: 1, M: 2, S: 3, H: 4, X: 5 })[e.power] || 2;

export function createCombatFoley() {
  let match, previous = [], variations = new Map();
  return (st, mode, signatureAvailable = true) => {
    const fresh = match !== st;
    if (fresh || st.events.some(e => e.t === 'trainingReset')) { previous = []; variations = new Map(); }
    match = st;
    const cues = [];
    const add = (clip, gain, side, rate = 1) => {
      if (clip) cues.push({ clip, gain, side, rate });
    };

    if (fresh && st.phase === 'intro' && !st.training) add('cue-round', .42);
    if (st.phase === 'fight') {
      st.f.forEach(f => {
        const clip = resourceSound(f);
        if (!clip || f.state !== 'attack') return;
        const before = previous[f.side];
        if (before?.sf === f.sf && before.move === f.moveKey && before.state === f.state) return;
        // Zero-hit poses use startup. Attacks use the first actual hitbox frame.
        const release = f.move.hits[0]?.from ?? f.move.startup;
        if (f.sf === release) add(clip, f.move.type === 'super' ? .28 : .18, f.side);
      });
    }
    previous = st.f.map(f => ({ sf: f.sf, move: f.moveKey, state: f.state }));

    const events = st.events;
    const surfaceSounds = new Set();
    // Several overlapping entities can resolve together. Keep the strongest
    // confirmed contact per attacker, including simultaneous hits on both sides.
    const contacts = new Map();
    for (const e of events) if (e.t === 'hit') {
      const old = contacts.get(e.side);
      if (!old || contactWeight(e) > contactWeight(old) || contactWeight(e) === contactWeight(old) && (e.dmg || 0) > (old.dmg || 0)) contacts.set(e.side, e);
    }
    for (const e of events) {
      const side = e.side;
      const rate = 1 + (((st.frame + (side || 0) * 3) % 7) - 3) * .019;
      if (e.t === 'hit') {
        if (contacts.get(side) !== e) continue;
        const [family, gain] = impact(e.power);
        const index = variations.get(family) || 0;
        variations.set(family, index + 1);
        const clip = family + ['', '-b', '-c'][index % 3];
        if (st.f[side]?.ch.id === 'cica' && ['5S', '2S', 'SA3'].includes(e.key)) {
          add('spray', .22, side, rate);
          continue;
        }
        // Three independent takes plus subtle pitch/level changes, one voice
        // per impact. Counters add weight without a second metallic layer.
        add(clip, gain * (e.combo > 3 ? .85 : 1) * (e.kind ? .85 : 1) * (e.ctr && e.combo <= 1 ? 1.08 : 1), side, [1, .985, 1.015][index % 3]);
      } else if (e.t === 'move') {
        // A button press is not a contact, including weapon swings.
        continue;
      } else if (e.t === 'super' || e.t === 'spawn' || e.t === 'finale') {
        // Offensive audio waits for collision confirmation, including projectiles.
        continue;
      } else if (e.t === 'strike') {
        if (!contacts.has(side)) continue;
        const clip = STRIKES[e.kind];
        if (!clip) continue;
        const key = `${side}:${clip}`;
        if (surfaceSounds.has(key)) continue;
        surfaceSounds.add(key);
        add(clip, .16, side, rate);
      } else if (e.t === 'jump' || e.t === 'land') {
        if (e.t === 'land') add(e.hard ? 'land-hard' : 'step', e.hard ? .25 : .08, side, rate);
      } else if (e.t === 'splash') {
        // A projectile hitting the floor is not a hit on the opponent.
        continue;
      } else if (e.t === 'freeze') {
        if (!signatureAvailable || st.f[1 - side]?.ch.id !== 'majis') add('ice', .35, side);
      } else if (e.t === 'ko') {
        if (!surfaceSounds.has('ko')) add('ko', .55);
        surfaceSounds.add('ko');
      } else if (e.t === 'over') {
        add(e.winner == null ? 'cue-draw' : e.winner === 0 || mode === 'vs2' ? 'cue-victory' : 'cue-defeat', .49);
      } else if (EVENTS[e.t]) {
        const [clip, gain] = EVENTS[e.t];
        if (e.t === 'block') {
          const key = `${side}:guard`;
          if (surfaceSounds.has(key)) continue;
          surfaceSounds.add(key);
        }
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

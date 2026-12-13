import { SYS } from '../data/system.js';

const MAJIS_SWINGS = {
  '6S': 'majis-power', '4S': 'majis-solo', c2: 'majis-slide', SA3: 'majis-quake',
};
const MAJIS_PROJECTILES = { '5S': 'majis-riff', '2S': 'majis-low', c1: 'majis-pick', SA1: 'majis-feedback' };
const TREMOR = [null, 'tremor-one', 'tremor-two', 'tremor-three'];
export const BELGA_TEMPO = [0, 82, 96, 112, 128];

export function replacesCombatCue(event, fighter) {
  if (fighter?.ch.id !== 'majis') return false;
  if (event.t === 'super') return event.level === 1 || event.level === 3;
  return event.t === 'move' && (Object.hasOwn(MAJIS_SWINGS, event.key) || Object.hasOwn(MAJIS_PROJECTILES, event.key));
}

/** Reads the combat clock and events without changing the simulation. One pulse leads in mirror matches. */
export function createFighterAudioCues() {
  let match, round, previous, phase = 0, beat = 0, relevant = false;
  return st => {
    if (match !== st) {
      relevant = st.f.some(f => f.ch.id === 'majis' || f.ch.id === 'belga');
      if (!relevant) match = st;
    }
    if (!relevant) return [];
    const snapshots = st.f.map(f => ({ frost: f.status.frost, bpm: f.res.bpm || 0, sf: f.sf, move: f.moveKey, state: f.state }));
    const reset = match !== st || round !== st.round || st.events.some(e => e.t === 'trainingReset');
    if (reset || st.phase !== 'fight') {
      match = st;
      round = st.round;
      previous = snapshots;
      phase = 0;
      beat = 0;
      return [];
    }
    const cues = [];
    const cue = (clip, side, gain) => cues.push({ clip, side, gain });
    for (const f of st.f) {
      const side = f.side, current = snapshots[side], before = previous[side];
      if (f.ch.id === 'majis') {
        if (st.events.some(e => e.t === 'super' && e.side === side)) cue('majis-charge', side, .28);
        const chord = MAJIS_SWINGS[f.moveKey];
        const frame = current.sf;
        if (chord && current.state === 'attack' && (before.sf !== frame || before.move !== current.move || before.state !== current.state)) {
          const attack = f.move.hits.findIndex(hit => hit.from === frame);
          if (attack === 0) cue(chord, side, f.move.isTurbo ? .46 : .38);
          else if (attack > 0 && f.moveKey === 'SA3') cue('majis-quake-hit', side, attack === f.move.hits.length - 1 ? .36 : .22);
        }
        for (const e of st.events) if (e.t === 'spawn' && e.side === side && (e.kind === 'note' || e.kind === 'ice')) {
          const sample = e.kind === 'ice' ? 'majis-low' : MAJIS_PROJECTILES[f.moveKey] || 'majis-riff';
          cue(sample, side, f.move?.isTurbo ? .44 : .36);
        }
        const rival = 1 - side;
        if (st.events.some(e => e.t === 'freeze' && e.side === rival)) cue('tremor-lock', rival, .40);
        else if (snapshots[rival].frost > previous[rival].frost) {
          const sample = TREMOR[snapshots[rival].frost];
          if (sample) cue(sample, rival, .29);
        }
      }
      if (f.ch.id === 'belga') {
        if (current.bpm > before.bpm) {
          if (current.bpm === 4) cue('belga-rise', side, .30);
          cue('belga-hat', side, .12 + current.bpm * .025);
        } else if (current.bpm < before.bpm && st.events.some(e => e.t === 'hit' && e.side === 1 - side)) {
          cue('belga-drop', side, .27);
        }
      }
    }
    const [left, right] = snapshots.map(f => f.bpm);
    const leader = left >= right ? 0 : 1, level = Math.max(left, right);
    if (!level) {
      phase = 0;
      beat = 0;
    } else if (!st.freeze) {
      phase += BELGA_TEMPO[level] / (SYS.FPS * 60);
      if (phase >= 1) {
        phase -= 1;
        cue(beat % 2 ? 'belga-snare' : 'belga-kick', leader, .115 + level * .018);
        beat++;
      }
    }
    previous = snapshots;
    return cues;
  };
}

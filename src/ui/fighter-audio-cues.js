/** Quiet character accents only after a confirmed collision, never a button. */
export function createFighterAudioCues() {
  let match, previous = [];
  return st => {
    const fresh = match !== st || st.events.some(e => e.t === 'trainingReset');
    const snapshot = st.f.map(f => ({ frost: f.status.frost, bpm: f.res.bpm || 0 }));
    if (fresh || st.phase !== 'fight') { match = st; previous = snapshot; return []; }
    const cues = [];
    // Freeze is meaningful contact feedback, not a note on every swing or hit.
    for (const e of st.events) if (e.t === 'freeze' && st.f[1 - e.side]?.ch.id === 'majis') {
      if (!cues.some(c => c.clip === 'tremor-lock' && c.side === e.side)) cues.push({ clip: 'tremor-lock', side: e.side, gain: .13 });
    }
    // Belga's maximum BPM is a single quiet status accent after landing a hit.
    for (const f of st.f) if (f.ch.id === 'belga' && snapshot[f.side].bpm === 4 && previous[f.side].bpm < 4 && st.events.some(e => e.t === 'hit' && e.side === f.side)) {
      cues.push({ clip: 'belga-hat', side: f.side, gain: .065 });
    }
    previous = snapshot;
    return cues;
  };
}

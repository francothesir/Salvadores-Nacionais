/** Opt-in, local-only combat evidence. Reads simulation state; never advances RNG. */
import { captureMatch, matchChecksum } from '../core/replay.js';
export const PLAYTEST_INPUT_COLUMNS = ['x', 'y', 'L', 'M', 'H', 'S', 'G', 'T', 'X'];
export const PLAYTEST_FIGHTER_COLUMNS = ['x', 'y', 'hp', 'state', 'moveFrame', 'moveKey', 'super', 'ginga', 'rounds', 'form'];
const clone = value => JSON.parse(JSON.stringify(value));
const inputRow = input => PLAYTEST_INPUT_COLUMNS.map(key => Number(input?.[key]) || 0);
const fighterRow = f => [f.x, f.y, f.hp, f.state, f.sf, f.moveKey || null, f.super, f.ginga, f.rounds, f.ch.form || 1];
const snapshot = st => ({ frame: st.frame, round: st.round, phase: st.phase, timer: st.timer, winner: st.winner, fighters: st.f.map(fighterRow) });
const EVENT_TYPES = new Set(['move','hit','block','perfect','parry','armor','clash','super','grab','tech','ko','round','over','fight','timeup','trainingReset','transform','spawn','strike','burnout','recover','freeze','ban','banish']);
export function rulesFingerprint(rules) {
  const text = JSON.stringify(rules); let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}
export function createPlaytestRecorder({ now = Date.now, maxSteps = 108000, getRules = () => ({}) } = {}) {
  let active = false, data = null, current = null, owner = null, steps = 0, screen = null;
  function closeMatch(reason) {
    if (!current || current.endedAt) return;
    current.endedAt = now(); current.endReason = reason;
    current = null; owner = null;
  }
  function finish(reason) {
    if (active) { closeMatch(reason); active = false; data.endedAt = now(); data.endReason = reason; }
  }
  function stop(reason = 'user') {
    if (!data) return null;
    finish(reason); return clone(data);
  }
  function startMatch(st, meta = {}) {
    if (!active || !st || owner === st) return;
    closeMatch('new-match');
    current = { index: data.matches.length, startedAt: now(), metadata: clone(meta), characters: st.f.map(f => ({ id: f.ch.id, form: f.ch.form || 1, maxHp: f.maxHp })), training: st.training, damageMultipliers: [...st.dmgMul], initial: snapshot(st), inputs: [], frames: [], events: [], summary: { damage: [0,0], hits: [0,0], blocksReceived: [0,0], moves: [{},{}], winner: null } };
    current.initialState = captureMatch(st); current.rngStates = []; current.replayable = true; current.boundaries = {};
    data.matches.push(current); owner = st;
  }
  return {
    begin(meta = {}) {
      if (active) return this.status();
      const rules = getRules();
      data = { schema: 'salvadores-playtest-v2', replaySupport: 'version-matched snapshots + pre-step RNG + per-step checksum; v1 remains analysis-only', startedAt: now(), metadata: clone(meta), rulesFingerprint: rulesFingerprint(rules), rules: clone(rules), inputColumns: PLAYTEST_INPUT_COLUMNS, fighterColumns: PLAYTEST_FIGHTER_COLUMNS, matches: [], screens: [], markers: [], limits: { maxSteps } };
      active = true; current = null; owner = null; steps = 0; screen = null;
      return this.status();
    },
    startMatch,
    beforeStep(st) {
      if (!active) return;
      if (owner !== st) startMatch(st,{partial:true,seed:null});
      if (!current.frames.length) current.initialState = captureMatch(st);
      if (current.boundaryPending) { current.boundaries[current.frames.length] = captureMatch(st); delete current.boundaryPending; }
      current.pendingRng = st.rng.getState();
    },
    recordStep(st, in0, in1) {
      if (!active) return;
      if (steps >= maxSteps) { finish('step-limit'); return; }
      if (owner !== st) startMatch(st, { partial: true, seed: null });
      const index = current.frames.length, inputs = [inputRow(in0), inputRow(in1)];
      const last = current.inputs.at(-1);
      if (!last || JSON.stringify(last.players) !== JSON.stringify(inputs)) current.inputs.push({ step: index, players: inputs });
      if (current.pendingRng === undefined) current.replayable = false;
      current.rngStates.push(current.pendingRng ?? null); delete current.pendingRng;
      current.frames.push({ ...snapshot(st), checksum: matchChecksum(st) }); steps++;
      for (const event of st.events) {
        if (!EVENT_TYPES.has(event.t)) continue;
        const copy = clone(event); current.events.push({ step: index, frame: st.frame, ...copy });
        const side = event.side;
        if (event.t === 'hit' && (side === 0 || side === 1)) { current.summary.damage[side] += event.dmg || 0; current.summary.hits[side]++; }
        if (event.t === 'block' && (side === 0 || side === 1)) current.summary.blocksReceived[side]++;
        if (event.t === 'move' && (side === 0 || side === 1)) current.summary.moves[side][event.key] = (current.summary.moves[side][event.key] || 0) + 1;
      }
      current.summary.winner = st.winner;
      if (steps >= maxSteps) finish('step-limit');
    },
    note(st, event) {
      if (!active) return;
      if (owner !== st) startMatch(st, { partial: true, seed: null });
      current.events.push({ step: current.frames.length, frame: st.frame, ...clone(event) });
      current.boundaryPending = true;
    },
    transition(next) {
      if (!active || next === screen) return;
      if (screen === 'fight' && next !== 'fight') closeMatch(next);
      screen = next; data.screens.push({ at: now(), screen: next });
    },
    mark(label = 'Rever este momento') {
      if (!active) return false;
      data.markers.push({ at: now(), label, match: current?.index ?? null, step: current?.frames.length ?? null, frame: current?.frames.at(-1)?.frame ?? null });
      return true;
    },
    stop,
    export() { return data ? clone(data) : null; },
    status() { return { active, hasData: !!data, matches: data?.matches.length || 0, steps, limited: data?.endReason === 'step-limit' }; },
  };
}

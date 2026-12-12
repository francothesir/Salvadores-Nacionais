import { ALL } from '../data/characters/index.js';
import { demon } from '../data/characters/djabo.js';
import { makeRng, step } from './match.js';

// No eval or serialized executable code. Functions are references to the
// current, versioned roster; object aliases (barrier.lastHit) survive JSON.
const characters = new Map([...Object.values(ALL), demon].map(ch => [`${ch.id}:${ch.form || 1}`, ch]));
const charKeys = new Map([...characters].map(([key,ch]) => [ch,key]));
const functionKeys = new Map(), functions = new Map(), visited = new Set();
function register(value, key) {
  if (typeof value === 'function') { if (!functionKeys.has(value)) { functionKeys.set(value,key); functions.set(key,value); } return; }
  if (!value || typeof value !== 'object' || visited.has(value)) return;
  visited.add(value);
  for (const k of Object.keys(value).sort()) register(value[k], `${key}/${k}`);
}
for (const [key,ch] of characters) register(ch,key);

export function captureMatch(st) {
  const nodes = [], refs = new Map();
  function encode(value) {
    if (value === undefined) return { u: true };
    if (value === null || typeof value !== 'object' && typeof value !== 'function') {
      if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Non-finite replay state');
      return value;
    }
    if (value === st.rng) return { rng: st.rng.getState() };
    if (charKeys.has(value)) return { ch: charKeys.get(value) };
    if (typeof value === 'function') {
      const key = functionKeys.get(value); if (!key) throw Error('Unregistered replay function');
      return { fn: key };
    }
    if (refs.has(value)) return { ref: refs.get(value) };
    const index = nodes.length; refs.set(value,index);
    const node = { array: Array.isArray(value), entries: [] }; nodes.push(node);
    node.entries = Object.keys(value).map(key => [key,encode(value[key])]);
    return { ref: index };
  }
  return { schema: 'salvadores-match-v1', root: encode(st), nodes };
}

export function restoreMatch(data) {
  if (data?.schema !== 'salvadores-match-v1' || !Array.isArray(data.nodes) || data.nodes.length > 100000) throw Error('Invalid replay snapshot');
  const objects = data.nodes.map(node => node.array ? [] : {});
  function decode(value) {
    if (value === null || typeof value !== 'object') return value;
    if ('u' in value) return undefined;
    if ('ch' in value) { if (!characters.has(value.ch)) throw Error('Unknown replay character'); return characters.get(value.ch); }
    if ('fn' in value) { if (!functions.has(value.fn)) throw Error('Unknown replay function'); return functions.get(value.fn); }
    if ('rng' in value) return makeRng(value.rng);
    if ('ref' in value && Number.isInteger(value.ref) && value.ref >= 0 && value.ref < objects.length) return objects[value.ref];
    throw Error('Invalid replay reference');
  }
  data.nodes.forEach((node,i) => {
    for (const [key,value] of node.entries) {
      if (['__proto__','prototype','constructor'].includes(key)) throw Error('Invalid replay property');
      Object.defineProperty(objects[i],key,{value:decode(value),writable:true,enumerable:true,configurable:true});
    }
  });
  return decode(data.root);
}

export function matchChecksum(st) {
  // Input objects can be shared by a producer or freshly allocated by a replay.
  // Check values, not those irrelevant allocation identities. Snapshot encoding
  // separately preserves the aliases that the entity solver actually uses.
  const text = JSON.stringify(st, (key,value) => {
    if (value === st.rng) return { rng: st.rng.getState() };
    if (charKeys.has(value)) return { ch: charKeys.get(value) };
    if (typeof value === 'function') return { fn: functionKeys.get(value) };
    return value;
  }); let hash = 2166136261;
  for (let i=0;i<text.length;i++) hash = Math.imul(hash ^ text.charCodeAt(i),16777619);
  return (hash >>> 0).toString(16).padStart(8,'0');
}

export function replayMatch(recording, columns = ['x','y','L','M','H','S','G','T','X']) {
  if (!recording.replayable || !recording.initialState || recording.rngStates?.length !== recording.frames.length) throw Error('Recording has no complete pre-step replay data');
  const st = restoreMatch(recording.initialState); let cursor = 0;
  for (let i=0;i<recording.frames.length;i++) {
    while (cursor+1 < recording.inputs.length && recording.inputs[cursor+1].step <= i) cursor++;
    const inputs = recording.inputs[cursor].players.map(row => Object.fromEntries(columns.map((key,k) => [key,row[k]])));
    if (recording.boundaries?.[i]) Object.assign(st,restoreMatch(recording.boundaries[i]));
    st.rng.setState(recording.rngStates[i]);
    step(st,...inputs);
    if (recording.frames[i].checksum !== matchChecksum(st)) throw Error(`Replay diverged at step ${i} (frame ${st.frame})`);
  }
  return st;
}

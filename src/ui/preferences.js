import { browserStorage, readStored, writeStored } from './storage.js';
export const DEFAULTS = Object.freeze({ reducedEffects: false, leftHanded: false, largeButtons: false });
export function loadPreferences(storage = browserStorage()) {
  let raw;
  try { raw = JSON.parse(readStored('sn-opcoes', storage) || '{}'); } catch { raw = {}; }
  const p = { ...DEFAULTS };
  for (const key of ['reducedEffects', 'leftHanded', 'largeButtons']) if (typeof raw?.[key] === 'boolean') p[key] = raw[key];
  return p;
}
export function savePreferences(p, storage = browserStorage()) {
  writeStored('sn-opcoes', JSON.stringify(p), storage);
}

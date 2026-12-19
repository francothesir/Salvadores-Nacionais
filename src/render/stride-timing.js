import { SYS } from '../data/system.js';

// Measured in ticks of travel at normal speed. The repeated contact poses at
// the ends of several sheets need short exposures, the passing legs longer.
// Each list is a full two-step cycle and wraps directly to the opposite foot.
const francoWalk = [0,1,1,1,2,2,2,3,3,4,4,5,5,5,6,7,8,8,8,9,9,9,9,10,10,10,10,11];
const periods = {
  cica: { andar: 30, 'andar-tras': 30 },
  mdep: { andar: 30, 'andar-tras': 40, correr: 16 },
  ryuchi: { andar: 24, correr: 12 },
};
const cell = (index, count) => (index + .5) / count;

// These frames have a planted foot. Skip the tucked jump in both Franco packs.
const francoRetreat = [0,1,1,2,2,6,6,7,7,7,8,8,8,8,9,9,9,10,10,11,11];
const settle = { ryuchi: 6, dney: 6 };
const evades = new WeakMap();

/** The last few recovery drawings may play over neutral. Any real action,
 * including a walk, takes priority. Never lengthen invulnerability or stun. */
export function evadeView(f) {
  if (!settle[f.ch.id]) return f;
  const owner = f.spriteSource || f;
  if (f.state === 'backdash') evades.set(owner, f.face);
  else if (f.state === 'idle' && f.sf < settle[f.ch.id] && evades.get(owner) === f.face) {
    return { ...f, spriteSource: owner, state: 'backdash', sf: SYS.BACKDASH.frames + f.sf };
  } else evades.delete(owner);
  return f;
}

export function strideProgress(f, a) {
  const id = f.ch?.id;
  if (f.state === 'backdash' && a.name === 'recuo') {
    if (id === 'franco') return cell(francoRetreat[Math.min(f.sf, francoRetreat.length - 1)], 12);
    if (id === 'ryuchi' || (id === 'dney' && !f.ch.spriteArtTimelines)) return Math.min(.999, f.sf / (SYS.BACKDASH.frames + settle[id]));
  }
  if (!a.loop || !Number.isFinite(a.clock)) return null;
  if (id === 'franco' && a.name === 'andar') {
    return cell(francoWalk[Math.floor(a.clock + 1e-7) % francoWalk.length], 12);
  }
  const period = periods[id]?.[a.name];
  return period ? ((a.clock + 1e-7) % period) / period : null;
}

// Opaque sole in each 768px retreat drawing. The airborne cells are never
// selected. Both native directions have different registration.
const soles = {
  franco: [701,701,700,null,null,null,681,685,698,697,697,700],
  'franco-esquerda': [698,697,694,null,null,null,681,673,686,687,689,690],
};
export function retreatOffset(pack, index, size) {
  const sole = soles[pack]?.[index];
  return sole ? (700 - sole) * size / 768 : 0;
}

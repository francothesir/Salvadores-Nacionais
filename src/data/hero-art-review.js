/** Visual review 2026-12-17: keep the original complete poses for rejected HD
 * actions. The source atlases remain preserved for a future corrected delivery.
 * This gate also applies after reimporting a generated action library. */
export const HERO_ART_REJECTIONS = {
  dney: {
    'defesa-agachado': 'Airborne feet in a grounded guard.',
    'golpe-5S': 'Arm retracts before the shot; original sequence has full extension.',
    'golpe-5S-turbo': 'Incomplete firing gesture.',
    'golpe-6S': 'Gun aims into the floor instead of along the low shot.',
    'golpe-6S-turbo': 'Gun aims into the floor instead of along the low shot.',
    'golpe-4S': 'Raised fist replaces the Glock firing pose.',
    'golpe-4S-turbo': 'Raised fist replaces the Glock firing pose.',
    'golpe-jS': 'Air punch replaces the Glock firing pose.',
    'golpe-SA1': 'Arm stays retracted during the first four shots.',
    'golpe-click': 'Missing extension in the dry-fire attempt.',
  },
};
// Expose passing drawings longer than the nearly identical contacts on the
// two sides of the splice. The same timeline drives previews and native art.
const run = Array.from({length: 24}, (_, tick) => Math.floor(tick / 2));
const motion = {
  majis: {
    andar: [0,1,1,1,1,2,2,2,2,3,3,3,3,4,5,6,7,7,7,7,8,8,8,8,9,9,9,9,10,11],
    correr: run,
  },
  dney: {
    andar: [0,1,1,1,1,2,2,2,2,3,3,4,4,5,6,6,7,7,7,7,9,9,9,9,10,10,11,8],
    'andar-tras': [0,1,1,1,2,2,2,2,3,3,3,3,4,4,5,6,7,7,7,8,8,8,8,9,9,9,9,10,10,11],
    correr: run,
    recuo: [0,1,1,2,2,3,3,3,4,4,5,5,5,6,6,7,7,7,8,8,9,9,9,10,10,11,11],
  },
  chapuh: { correr: run },
};

export function reviewedMotion(id, action, item) {
  const map = motion[id]?.[action];
  if (!map) return item;
  // Majis leans into the run, but the source sheet was painted at upright
  // height. Scale uniformly about the foot anchor in both directions.
  return { ...item, runtimeScale: id === 'majis' && action === 'correr' ? .768 * .91 : item.runtimeScale,
    cycleFrames: action === 'recuo' ? undefined : map.length,
    timeline: { ...item.timeline, sfToDrawing: map } };
}

export function applyHeroArtReview(library) {
  const reviewed = {};
  for (const [id, actions] of Object.entries(library)) {
    reviewed[id] = {};
    for (const [action, sides] of Object.entries(actions)) {
      if (HERO_ART_REJECTIONS[id]?.[action]) continue;
      reviewed[id][action] = Object.fromEntries(Object.entries(sides).map(([side, item]) =>
        [side, reviewedMotion(id, action, item)]));
    }
  }
  return reviewed;
}

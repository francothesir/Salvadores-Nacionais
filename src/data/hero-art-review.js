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
export function applyHeroArtReview(library) {
  return Object.fromEntries(Object.entries(library).map(([id, actions]) => [id,
    Object.fromEntries(Object.entries(actions).filter(([action]) => !HERO_ART_REJECTIONS[id]?.[action]))]));
}

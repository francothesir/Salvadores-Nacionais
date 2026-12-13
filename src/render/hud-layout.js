// Reuse the existing panels under the life bars on landscape touch screens.
export const COMPACT_RESOURCE_OFFSET = -770;
export function resourceHudAreas(compactResources = false) {
  const y = 929 + (compactResources ? COMPACT_RESOURCE_OFFSET : 0);
  return [24, 1920 - 759].map(x => ({x, y, w:735, h:136}));
}

/** Two dedicated rows keep labels, charges and auxiliary text disjoint. */
export function mechanicHudLayout(m, right = false) {
  const count = Math.max(0, Math.min(12, m.pips || 0));
  const step = Math.min(31, 200 / Math.max(1, count));
  const pipWidth = count ? (count - 1) * step + Math.min(23, step - 4) : 0;
  const mirror = x => right ? 1920 - x : x;
  const textStart = 150 + (count ? pipWidth + 22 : 0);
  return {
    label: { x: mirror(150), y: 944, width: 548, align: right ? 'right' : 'left' },
    pips: Array.from({ length: count }, (_, k) => ({ x: right ? mirror(150 + k * step) - Math.min(23, step - 4) : 150 + k * step,
      y: 960, w: Math.min(23, step - 4), h: 14 })),
    text: { x: mirror(textStart), y: 967, width: 700 - textStart, align: right ? 'right' : 'left' },
  };
}

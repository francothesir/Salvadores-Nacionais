// Reuse the existing panels under the life bars on landscape touch screens.
export const COMPACT_RESOURCE_OFFSET = -770;
export function resourceHudAreas(compactResources = false) {
  const y = 943 + (compactResources ? COMPACT_RESOURCE_OFFSET : 0);
  return [24, 1920 - 759].map(x => ({x, y, w:735, h:122}));
}

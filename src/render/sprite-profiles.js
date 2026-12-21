import { HERO_ART_ACTIONS } from '../data/hero-art-actions.js';
import { FIGHTER_EXCLUSIVE_ART } from '../data/fighter-exclusive-art.js';
import { characterSpriteBases } from './sprite-pack-ids.js';

/** Character metadata, including FX and independent facing packs, drives registration. */
export function spriteOptions(id, characters, metadata = {}) {
  const authored = Object.values(HERO_ART_ACTIONS).flatMap(actions => Object.values(actions).flatMap(facings => Object.values(facings))).some(item => item.pack === id);
  // Four shared slots across both directions: avoid evicting the first
  // walk with unrelated attack and hit strips before the opening bell.
  if (authored) return { warmupNames: ['parado', 'andar'], lazy: true, optionalWarmup: true, cacheGroup: id.replace(/-esquerda$/, ''), maxDecoded: 4, preloadPosters: true, trueAlpha: true, frames: 12, cellSize: 768, preload: [], prefetch: false, pinIdle: false, material: false, warmAll: false, warmRest: false };
  const exclusive = Object.values(FIGHTER_EXCLUSIVE_ART).flatMap(actions => Object.values(actions)).find(item => item.pack === id);
  if (exclusive) return { lazy: true, trueAlpha: true, material: false, frames: exclusive.frames, cellSize: 768, preload: [], prefetch: false, pinIdle: false, maxDecoded: 2, warmAll: false, warmRest: false, preloadPosters: true };
  const ch = characters.find(ch => characterSpriteBases(ch).some(base => [base, `${base}-fx`, `fx-${base}`].includes(id)));
  const effects = id.startsWith('fx-') || id.endsWith('-fx');
  const profile = metadata[id]?.profile || (effects ? ch?.spriteFxProfile || (ch?.spriteProfile !== 'twelve-frame' ? ch?.spriteProfile : undefined) : ch?.spriteProfile);
  const warmup = ch?.spriteWarmupByPack?.[id];
  // Antônio, his attacks and all paint layers are already RGBA. Keying or
  // recoloring them as a fighter also strips detail from the black spray.
  if (id === 'chapuh-fx' && warmup) return {
    lazy: true, frames: 4, trueAlpha: true, material: false, preload: [], prefetch: false,
    maxDecoded: warmup.names.length, warmupNames: warmup.names, warmupPriority: warmup.priority,
    cacheWarmup: false,
  };
  // Keep the native ink and alpha. These painted RGBA strips need neither
  // synthetic outlines nor a second WebGL surface spanning the entire atlas.
  const painted = id === 'mdep' || id === 'chapuh';
  const twelve = profile === 'twelve-frame';
  const ten = profile === 'ten-frame', six = profile === 'six-frame';
  return {
    // Pai has five simultaneous persistent FX (zone, shield, fury, two HUD icons).
    lazy: true, maxDecoded: warmup?.maxDecoded ?? (id === 'cica' ? 10 : id === 'fx-dney' ? 7 : ['pai-fujao-fx','laranjao-fx'].includes(id) ? 10 : twelve ? effects ? ch?.spriteFxMaxDecoded || 1 : ch?.spriteBodyMaxDecoded || 1 : effects ? 4 : ten ? 8 : 6),
    trueAlpha: twelve || ten || six, frames: twelve ? 12 : ten ? 10 : six ? 6 : 4,
    cellSize: twelve || ten ? 768 : six ? 500 : undefined,
    preload: [], prefetch: false, cacheGroup: warmup?.cacheGroup, cacheWarmup: ch?.spriteCacheWarmup !== false, warmupNames: warmup?.names, warmupPriority: warmup?.priority, preloadPosters: warmup?.posters, pinIdle: !twelve, material: !twelve && !painted, warmAll: twelve && ch?.spriteWarmAll !== false,
  };
}

/** Presentation metadata only: both forms retain the simulation id `djabo`. */
export const DJABO_FACING_PACKS = {
  politico: { right: 'djabo-politico', left: 'djabo-politico-esquerda' },
  demonio: { right: 'djabo-demonio', left: 'djabo-demonio-esquerda' },
};

// Zero-based contact cues in the authored strips; anticipation counts vary.
export const DJABO_CONTACT_DRAWINGS = {
  '2H': { right: 5, left: 5 },
  '6M': { right: 6, left: 6 },
  jL: { right: 4, left: 5 },
};

export const DJABO_SPRITE_PROFILE = {
  spriteProfile: 'twelve-frame',
  spriteFxProfile: 'twelve-frame',
  spriteFxMaxDecoded: 6,
  spriteRecovery: true,
  // Prepare a bounded entry set; other actions load only when demanded.
  spriteWarmAll: false,
  // Each form shares four recent poses across its independently drawn facings:
  // eight 12x768 atlases = 216 MiB, before transient decodes and FX.
  spriteBodyMaxDecoded: 4,
  spriteCacheWarmup: false,
  spriteWarmupByPack: {
    ...Object.fromEntries(Object.values(DJABO_FACING_PACKS.politico).map(id => [id, {
      cacheGroup: 'djabo-politico-body', priority: 'essential', names: ['parado', 'correr'], posters: ['parado', 'andar', 'correr', 'defesa-em-pe', 'dano-alto'],
    }])),
    ...Object.fromEntries(Object.values(DJABO_FACING_PACKS.demonio).map(id => [id, {
      cacheGroup: 'djabo-demonio-body', priority: 'essential', names: ['parado', 'transformacao'], posters: ['parado', 'transformacao'],
    }])),
    'djabo-fx': { priority: 'essential', names: ['transformacao-aura'], posters: ['transformacao-aura'] },
  },
  spriteAdditionalPacks: Object.values(DJABO_FACING_PACKS).flatMap(Object.values),
};

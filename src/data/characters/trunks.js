import { mv, bx, baseNormals, proj } from '../movekit.js';

/**
 * TRUNKS — armadilhas e agarrões. Chuta e morde com super dentes.
 * Supers: A LIGAÇÃO (uma ambulância cai e explode) e LEGIÃO DE CÃES.
 * Mecânica: CHAMADA. Marca o chão onde o rival está; depois de 2 segundos
 * um ataque cai naquele ponto. Só existe uma marca por vez: o jogo dele é
 * segurar ou empurrar o rival para dentro dela.
 */
const MARK_DELAY = 120;
const hasMark = (st, f) => st.ents.some((e) => e.owner === f.side && e.kind === 'mark');
const mark = (o = {}) => ({
  make: (st, f) => (hasMark(st, f) && !o.force ? null : proj({ kind: 'mark', behavior: 'strike', x: 0, y: 0, w: o.w || 220, h: 760, vx: 0, delay: o.delay ?? MARK_DELAY, life: 8, dmg: o.dmg ?? 1300, hitstun: 30, blockstun: 24, push: [0, 60], ginga: 1500, launch: [0, 30], kd: 'hard', stop: 14, juggle: 2, color: '#ffdf50', extra: { at_opponent: true, delay0: o.delay ?? MARK_DELAY } })),
});

const moves = {
  ...baseNormals({ reach: 1.05, dmg: 1.22, anims: { M: 'kickM', H: 'kickHigh', lowM: 'sweepM' } }),
  // O botão Forte é a mordida com os super dentes.
  '5H': mv({ name: 'Mordida', btn: 'H', startup: 11, active: 5, recovery: 21, box: bx(30, 280, 240, 190), dmg: 1050, anim: ['heavyWind', 'overhead'], fx: 'bite', motion: [{ from: 5, to: 12, vx: 8 }], tags: ['poke', 'mid', 'heavy'] }),
  jH: mv({ name: 'Mordida Aérea', btn: 'H', air: true, startup: 8, active: 6, recovery: 6, guard: 'high', box: bx(10, 40, 200, 220), dmg: 900, hitstun: 24, anim: ['jumpUp', 'jHeavy'], fx: 'bite', cancel: [], tags: ['air', 'jumpin'] }),
  '2S': mv({ name: 'Chamada', startup: 16, active: 1, recovery: 18, anim: ['call', 'call'], spawn: [{ at: 16, ...mark() }], range: 1500, tags: ['zone', 'far', 'setup'],
    turbo: { spawn: [{ at: 12, ...mark({ delay: 80 }) }], startup: 12 } }),
  '5S': mv({ name: 'Abocanhada', startup: 8, active: 3, recovery: 30, guard: 'throw', box: bx(20, 140, 190, 260), dmg: 1600, anim: ['throwReach', 'throwReach'], cancel: [], tags: ['throw', 'close'],
    turbo: { startup: 6, dmg: 1900, box: bx(20, 140, 240, 260) } }),
  '6S': mv({ name: 'Ombrada', startup: 15, active: 5, recovery: 24, box: bx(20, 190, 190, 230), dmg: 900, hitstun: 24, push: [430, 200], anim: ['blindWind', 'blindHit'], armor: { from: 3, to: 15, hits: 1 }, motion: [{ from: 6, to: 20, vx: 14 }], tags: ['mid', 'advance', 'armor'],
    turbo: { armor: { from: 1, to: 15, hits: 2 }, dmg: 1100, launch: [17, 13], kd: 'hard' } }),
  '4S': mv({ name: 'Gancho da Rua', startup: 6, active: 6, recovery: 28, box: bx(0, 240, 190, 330), dmg: 1100, launch: [4, 29], anim: ['riseWind', 'upper'], inv: [{ from: 2, to: 12, type: 'air' }], cancel: [], tags: ['antiair'],
    turbo: { dmg: 1400, inv: [{ from: 1, to: 12, type: 'strike' }] } }),
  c1: mv({ name: 'Puxão', startup: 12, active: 4, recovery: 22, box: bx(40, 200, 340, 170), dmg: 500, hitstun: 34, pull: 380, anim: ['castWind', 'throwReach'], tags: ['mid', 'pull'] }),
  c2: mv({ name: 'Dentada', startup: 11, active: 4, recovery: 22, box: bx(20, 290, 215, 180), dmg: 1000, hitstun: 26, push: [260, 140], anim: ['heavyWind', 'overhead'], fx: 'bite', motion: [{ from: 5, to: 14, vx: 13 }], tags: ['close', 'advance'] }),
  // A Ligação: ele faz uma ligação e uma ambulância despenca do céu em cima do rival e explode.
  SA1: mv({ name: 'A Ligação', btn: 'X', startup: 8, active: 1, recovery: 34, anim: ['call', 'call'], cost: { super: 1000 }, inv: [{ from: 1, to: 12, type: 'all' }],
    spawn: [{ at: 8, make: (st, f) => proj({ kind: 'ambulance', behavior: 'strike', x: 0, y: 0, w: 380, h: 900, vx: 0, delay: 26, life: 10, dmg: 2100, hitstun: 40, blockstun: 26, push: [0, 70], ginga: 2000, launch: [3, 32], kd: 'hard', stop: 18, juggle: 3, chip: 0.35, color: '#ff3b30', extra: { at_opponent: true, delay0: 26 } }) }],
    range: 1500, tags: ['super'] }),
  // Chama uma legião de cachorros que atravessa a tela.
  // O primeiro cão entra no quadro 4: a antecipação declarada acompanha esse evento.
  SA3: mv({ name: 'Legião de Cães', btn: 'X', startup: 3, active: 51, recovery: 36, anim: ['call', 'call'], cost: { super: 3000 }, inv: [{ from: 1, to: 20, type: 'all' }],
    spawn: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ at: 4 + i * 5, ...proj({ kind: 'dog', behavior: 'fly', x: -40 - (i % 3) * 50, y: i % 4 === 3 ? 120 : 0, w: 130, h: 100, vx: 27 + (i % 3) * 2, life: 110, dmg: i === 7 ? 1300 : 500, hitstun: 30, push: [15, 30], chip: 0.3, launch: i === 7 ? [14, 26] : null, kd: 'hard', color: '#a86f46' }) })),
    range: 1500, tags: ['super', 'big'] }),
};

export default {
  id: 'trunks',
  name: 'TRUNKS',
  style: 'Armadilhas e agarrões',
  mechName: 'CHAMADA',
  mechDesc: 'A Chamada marca um ponto fixo no chão. O ataque cai ali após dois segundos. Use o Puxão para trazer o rival de volta à marca.',
  colors: { skin: '#9a6a48', top: '#4a2a7a', bottom: '#3a3a40', accent: '#ffdf50', hair: '#6b4a2a', shoe: '#e8e8e8' },
  look: { hair: 'dreads', weapon: 'phone', sleeves: 'long' },
  walkF: 6.2, walkB: 4.8, jumpScale: 0.98, hpScale: 1.18,
  moves,
  // Qual tira do kit de sprites cada animação usa (production/sprites/final/trunks)
  spriteAlias: {},
  spriteProfile: 'six-frame',
  spriteScale: 0.7574,
  spriteRecovery: true,
  spriteStatePhases: true,
  spritePhasedMoves: Object.keys(moves),
  mech: {
    init(f) {
      f.res = {};
    },
    hud(f, o, st) {
      const m = st ? st.ents.find((e) => e.owner === f.side && e.kind === 'mark') : null;
      return { label: 'CHAMADA', pips: 0, value: 0, text: m ? `CAINDO EM ${Math.ceil(m.delay / 60)}s` : 'PRONTA', ready: !m, color: '#ffdf50' };
    },
    // CPU: marca o chão uma vez e depois puxa o rival para cima da marca
    aiPlan(st, f, o, dist, rnd) {
      if (!hasMark(st, f)) return rnd() < 0.2 ? { key: '2S' } : null;
      if (dist < 380 && dist > 150 && rnd() < 0.3) return { key: 'c1' };
      if (dist < 200 && rnd() < 0.25) return { key: '5S' };
      return null;
    },
  },
  ai: { aggression: 0.6, block: 0.5, antiAir: 0.55, range: 'close' },
};

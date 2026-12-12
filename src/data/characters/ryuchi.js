import { mv, bx, baseNormals, proj } from '../movekit.js';

/**
 * RYUCHI — espadachim de longo alcance. Bate fraco e forte com a espada samurai.
 * Super: AGUDO SUPREMO — um agudo com a voz que quebra tudo em volta.
 * Mecânica: POSTURA DA LÂMINA. Segure ↓+Especial para guardar a espada e
 * carregar o Fio (3 níveis). Soltar = corte carregado. Na postura, Leve = corte
 * instantâneo e Médio = contra-ataque.
 */
const FIO_STEP = 25;
const fio = (t) => Math.min(3, Math.floor((t || 0) / FIO_STEP));
const REL = [[700, 320, 20], [1000, 400, 22], [1400, 480, 24], [1900, 580, 26]];

const slashWave = (o = {}) => proj({ kind: 'slash', x: 120, y: 190, w: 70, h: 190, vx: 17, life: 90, dmg: 600, color: '#d2edf8', ...o });

const moves = {
  ...baseNormals({ reach: 1.26, speed: 1, anims: { L: 'slash', M: 'slash', H: 'slash', lowM: 'whipLow', up: 'slashUp', jH: 'jHeavy' } }),
  // Apertar Leve três vezes solta os Três Cortes (sai mesmo sem acertar).
  '5L': mv({ name: 'Corte Um', btn: 'L', startup: 5, active: 3, recovery: 14, box: bx(30, 270, 250, 100), dmg: 300, anim: ['punchWind', 'slash'], flags: { string: { btn: 'L', key: '5LL' } }, tags: ['poke', 'close'] }),
  '5LL': mv({ name: 'Corte Dois', btn: 'L', startup: 6, active: 3, recovery: 17, box: bx(30, 220, 300, 160), dmg: 400, hitstun: 18, anim: ['slash', 'slashUp'], motion: [{ from: 2, to: 7, vx: 6 }], flags: { string: { btn: 'L', key: '5LLL' } }, cancel: ['special', 'super', 'rush'], tags: [] }),
  '5LLL': mv({ name: 'Três Cortes', btn: 'M', startup: 8, active: 4, recovery: 26, box: bx(30, 160, 360, 260), dmg: 700, launch: [9, 20], kd: 'hard', anim: ['stance', 'slash'], motion: [{ from: 3, to: 10, vx: 8 }], cancel: ['special', 'super'], tags: [] }),
  '2S': mv({ name: 'Postura da Lâmina', startup: 8, active: 1, recovery: 12, anim: ['stance', 'stance'], weapon: 'sheath', cancel: [], hold: { at: 8, btn: 'S', max: 150, follow: { L: 'stL', M: 'stM', release: 'stRel' } }, tags: ['setup'] }),
  stL: mv({ name: 'Corte Relâmpago', startup: 5, active: 3, recovery: 17, box: bx(30, 210, 360, 130), dmg: 650, hitstun: 20, anim: ['stance', 'slash'], cancel: ['super'], tags: [] }),
  stM: mv({ name: 'Contra-Lâmina', startup: 2, active: 14, recovery: 20, anim: ['stance', 'parry'], weapon: 'sheath', cancel: [], flags: { counter: { from: 3, to: 16, into: 'stCtr' } }, tags: [] }),
  stCtr: mv({ name: 'Contra-Lâmina', startup: 3, active: 4, recovery: 22, box: bx(-40, 150, 440, 300), dmg: 1500, launch: [10, 22], kd: 'hard', anim: ['stance', 'slash'], inv: [{ from: 1, to: 8, type: 'all' }], cancel: [], tags: [] }),
  ...Object.fromEntries(REL.map(([dmg, w, stun], i) => [`stRel${i}`, mv({ name: i === 3 ? 'Corte do Fio Pleno' : 'Corte Carregado', startup: 6, active: 4, recovery: 22, box: bx(30, 190, w, 170), dmg, hitstun: stun, crumple: i === 3, push: [160, 140], anim: ['stance', 'slash'], motion: [{ from: 3, to: 9, vx: 10 + i * 3 }], cancel: ['super'], tags: [] })])),
  '5S': mv({ name: 'Onda Cortante', startup: 15, active: 1, recovery: 26, anim: ['heavyWind', 'slash'], spawn: [{ at: 15, ...slashWave() }], range: 1400, tags: ['zone', 'far'],
    turbo: { spawn: [{ at: 12, ...slashWave({ vx: 22, hits: 2, dmg: 500 }) }] } }),
  '6S': mv({ name: 'Passo Cortante', startup: 10, active: 7, recovery: 22, box: bx(-110, 200, 320, 150), dmg: 900, hitstun: 24, anim: ['stance', 'slash'], motion: [{ from: 10, to: 17, vx: 36 }], flags: { phase: true }, range: 330, tags: ['mid', 'advance', 'far'],
    turbo: { dmg: 1100, launch: [-6, 24] } }),
  '4S': mv({ name: 'Lua Crescente', startup: 5, active: 9, recovery: 30, box: bx(0, 200, 240, 380), dmg: 1200, launch: [4, 30], anim: ['riseWind', 'slashUp'], inv: [{ from: 1, to: 7, type: 'strike' }], motion: [{ from: 5, to: 9, vx: 5, vy: 26 }], flags: { landEnds: true, landRecovery: 15 }, cancel: [], tags: ['antiair', 'reversal'],
    turbo: { dmg: 1500, inv: [{ from: 1, to: 11, type: 'all' }] } }),
  c1: mv({ name: 'Recuo Cortante', startup: 7, active: 4, recovery: 20, box: bx(30, 200, 390, 150), dmg: 700, push: [120, 120], anim: ['stance', 'slash'], motion: [{ from: 6, to: 16, vx: -15 }], tags: ['mid'] }),
  c2: mv({ name: 'Estocada', startup: 13, active: 4, recovery: 24, box: bx(40, 250, 480, 80), dmg: 950, hitstun: 24, anim: ['heavyWind', 'punchH'], motion: [{ from: 8, to: 15, vx: 12 }], tags: ['far', 'poke'] }),
  SA1: mv({ name: 'Agudo', btn: 'X', startup: 8, active: 18, recovery: 34, anim: ['superWind', 'burst'], fx: 'scream', cost: { super: 1000 }, inv: [{ from: 1, to: 12, type: 'all' }],
    hits: [{ from: 9, to: 12, box: bx(-240, 0, 560, 540), dmg: 700, hitstun: 30, push: [30, 40] }, { from: 22, to: 26, box: bx(-300, 0, 680, 580), dmg: 1300, launch: [12, 26], kd: 'hard' }], tags: ['super'] }),
  // A voz se propaga em cinco frentes: alcance total só no fim, com tempo para defender.
  // Invencibilidade cobre a preparação/primeiro pulso; o restante pode ser interrompido.
  SA3: mv({ name: 'Agudo Supremo', btn: 'X', startup: 18, active: 46, recovery: 40, anim: ['superWind', 'burst'], fx: 'scream', cost: { super: 3000 }, inv: [{ from: 1, to: 20, type: 'all' }],
    hits: [...[360, 720, 1080, 1350].map((radius, i) => ({ from: 19 + i * 9, to: 21 + i * 9, box: bx(-radius, 0, radius * 2, 620), dmg: 360, hitstun: 36, push: [20, 30] })), { from: 60, to: 64, box: bx(-1500, 0, 3000, 700), dmg: 2200, launch: [15, 30], kd: 'hard' }],
    range: 1500, tags: ['super', 'big'] }),
};

export default {
  id: 'ryuchi',
  name: 'RYUCHI',
  style: 'Espadachim de longo alcance',
  mechName: 'POSTURA DA LÂMINA',
  mechDesc: 'Segure ↓ + Especial para carregar o Fio. Solte para cortar, use Leve para cortar na hora ou Médio para contra-atacar durante a postura.',
  colors: { skin: '#e0b08a', top: '#2c3140', bottom: '#3a3530', accent: '#d2edf8', hair: '#1a1418', hat: '#17141a', shoe: '#f0f0f0' },
  look: { hair: 'beanie', weapon: 'katana', sleeves: 'long', glasses: false },
  walkF: 7.1, walkB: 5.4, jumpScale: 1.02, hpScale: 1,
  moves,
  // Qual tira do kit de sprites cada animação usa (production/sprites/final/ryuchi)
  spriteAlias: {},
  spriteProfile: 'six-frame', spriteScale: 0.7631, spriteRecovery: true,
  spriteFacingPacks: { right: 'ryuchi', left: 'ryuchi-esquerda' },
  // Parte das tiras do lado direito foi desenhada uns 12% menor que a pose parada.
  spriteStripScale: { ryuchi: Object.fromEntries(['andar', 'dano-baixo', 'defesa-agachado', 'escape-agarrao', 'golpe-2H', 'golpe-2L', 'golpe-2M', 'golpe-3H', 'golpe-4S', 'golpe-5H', 'golpe-5L', 'golpe-5LL', 'golpe-5LLL', 'golpe-5M', 'golpe-5S', 'golpe-blindado', 'golpe-c1', 'golpe-c2', 'golpe-jH', 'golpe-jL', 'golpe-jM', 'golpe-SA1', 'golpe-SA3', 'golpe-stL', 'golpe-stM', 'golpe-stRel0', 'golpe-stRel1'].map((n) => [n, 1.12])) },
  spriteStatePhases: true, spritePhasedMoves: Object.keys(moves),
  spriteHitFrames: { SA1: [2, 4], SA3: [2, 3, 2, 3, 4] },
  spriteHitGapFrames: { SA1: [3], SA3: [3, 2, 3, 2] },
  mech: {
    init(f) {
      f.res = {};
    },
    onMoveFrame(st, f, o, m) {
      if ((f.moveKey === 'SA3' || f.moveKey === 'SA1') && f.sf > m.startup && f.sf < (f.moveKey === 'SA3' ? 66 : 28) && f.sf % 5 === 0) st.events.push({ t: 'wave', side: f.side, art: 'ryuchi', x: f.x, y: 380, r: 160 + f.sf * 12, color: '#d2edf8' }, { t: 'shake', n: 10 });
    },
    remap(f, key) {
      return key === 'stRel' ? `stRel${fio(f.holdLevel)}` : key;
    },
    hud(f) {
      const n = f.state === 'attack' && f.moveKey === '2S' ? fio(f.holdT) : 0;
      return { label: 'FIO', pips: 3, value: n, ready: n >= 3, readyText: 'PLENO!', color: '#d2edf8' };
    },
    // CPU: entra na Postura da Lâmina e decide lá dentro (aiHold)
    aiPlan(st, f, o, dist, rnd) {
      if (o.state !== 'attack' && dist > 280 && dist < 650 && rnd() < 0.1) return { tag: '2S', seq: [{ y: -1, n: 1 }, { y: -1, S: 1, n: 2 }, { S: 1, n: 2 }] };
      return dist > 520 && rnd() < 0.2 ? { key: '5S' } : null;
    },
    /** Na postura: contra-ataca golpe que vem, corta quem chega perto, solta o Fio na distância certa. */
    aiHold(st, f, o, dist, rnd, level) {
      const t = f.holdT;
      const incoming = o.state === 'attack' && o.move.hits.length && o.sf <= o.move.startup && dist < o.move.range + 80;
      if (incoming && rnd() < 0.35 + level * 0.25) return { S: 1, M: 1 };
      if (dist < 300) return { S: 1, L: 1 };
      const need = dist < 380 ? 1 : dist < 470 ? 2 : 3;
      if ((fio(t) >= need && dist < 640) || t > 110) return {};
      return { S: 1 };
    },
  },
  ai: { aggression: 0.6, block: 0.5, antiAir: 0.65, range: 'mid' },
};

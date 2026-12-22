import { mv, bx, baseNormals } from '../movekit.js';

/**
 * FRANCO, THE SIR! — equilibrado. Bate com as mãos e usa o flash da câmera.
 * Supers: Explosão de tinta e Obra-Prima (pinta o rival e o joga para dentro de uma tela).
 * Mecânica: COMPASSO. Cada especial diferente que conecta (acerto ou defesa)
 * marca uma nota. Com 2 notas, o próximo especial diferente sai como FINAL:
 * versão turbinada de graça e com dano extra.
 */
// Measured in ticks of travel at normal speed. The repeated contact poses at
// the ends of several sheets need short exposures, the passing legs longer.
// Each list is a full two-step cycle and wraps directly to the opposite foot.
const francoWalk = [0,1,1,1,2,2,2,3,3,4,4,5,5,5,6,7,8,8,8,9,9,9,9,10,10,10,10,11];

const NOTE_WINDOW = 300;
const FINALE_DMG = 1.25;

const moves = {
  ...baseNormals({ reach: 1.1, dmg: 1.08 }),
  // O botão Forte é o flash da câmera: o clarão dá dano.
  '5H': mv({ name: 'Flash da Câmera', btn: 'H', startup: 9, active: 5, recovery: 18, box: bx(40, 200, 320, 240), dmg: 1000, motion: [{ from: 4, to: 10, vx: 7 }], anim: ['castWind', 'cast'], fx: 'flash', tags: ['poke', 'mid', 'heavy'] }),
  '2H': mv({ name: 'Flash pra Cima', btn: 'H', startup: 8, active: 6, recovery: 24, crouch: true, box: bx(10, 240, 190, 360), dmg: 900, launch: [3, 31], anim: ['crouch', 'upper'], fx: 'flash', inv: [{ from: 4, to: 13, type: 'air' }], cancel: ['special', 'super', 'jump'], tags: ['antiair', 'launcher'] }),
  jH: mv({ name: 'Flash Aéreo', btn: 'H', air: true, startup: 8, active: 6, recovery: 6, guard: 'high', box: bx(10, 0, 220, 240), dmg: 850, hitstun: 24, anim: ['jumpUp', 'jPunch'], fx: 'flash', cancel: [], tags: ['air', 'jumpin'] }),
  '5S': mv({ name: 'Flash Ofuscante', startup: 8, active: 3, recovery: 17, box: bx(40, 230, 250, 200), dmg: 500, hitstun: 22, blockstun: 22, push: [60, 50], ginga: 400, effects: [{ t: 'dazzle', n: 150, onBlock: true }], anim: ['castWind', 'cast'], fx: 'flash', tags: ['mid', 'pressure'],
    turbo: { startup: 7, dmg: 700, hitstun: 30, box: bx(40, 200, 330, 260) } }),
  '6S': mv({ name: 'Giro do Gueto', startup: 11, active: 10, recovery: 18, anim: ['spinWind', 'spin'], fx: 'spin',
    hits: [{ from: 13, to: 16, box: bx(-60, 200, 260, 150), dmg: 500, hitstun: 20 }, { from: 19, to: 22, box: bx(-60, 200, 280, 150), dmg: 600, launch: [8, 20], kd: 'soft' }],
    motion: [{ from: 6, to: 22, vx: 13 }], tags: ['mid', 'advance'],
    turbo: { hits: [{ from: 13, to: 15, box: bx(-60, 200, 260, 150), dmg: 450, hitstun: 20 }, { from: 17, to: 19, box: bx(-60, 200, 270, 150), dmg: 450, hitstun: 20 }, { from: 21, to: 23, box: bx(-60, 200, 290, 170), dmg: 650, launch: [4, 30] }], recovery: 18 } }),
  '2S': mv({ name: 'Pressão Nacional', startup: 10, active: 16, recovery: 16, anim: ['punchWind', 'flurry'], fx: 'flurry',
    hits: [0, 1, 2, 3].map((i) => ({ from: 11 + i * 4, to: 12 + i * 4, box: bx(30, 240, 210, 140), dmg: i === 3 ? 500 : 280, hitstun: 18, blockstun: 16, push: i === 3 ? [130, 90] : [25, 25], ginga: 450 })),
    motion: [{ from: 8, to: 24, vx: 7 }], flags: { mash: { btn: 'S', from: 11, to: 22, max: 2 } }, tags: ['close', 'pressure'],
    turbo: { hits: [0, 1, 2, 3, 4, 5].map((i) => ({ from: 9 + i * 3, to: 10 + i * 3, box: bx(30, 240, 220, 140), dmg: i === 5 ? 500 : 230, hitstun: 20, blockstun: 16, push: i === 5 ? [120, 80] : [20, 20], ginga: 450, launch: i === 5 ? [5, 26] : null })), startup: 8, recovery: 14 } }),
  '4S': mv({ name: 'Sobe o Som', startup: 5, active: 10, recovery: 30, anim: ['riseWind', 'rise'], fx: 'rise', box: bx(0, 200, 170, 320), dmg: 1100, launch: [4, 30], kd: 'soft',
    inv: [{ from: 1, to: 9, type: 'strike' }], motion: [{ from: 5, to: 9, vx: 5, vy: 27 }], flags: { landEnds: true, landRecovery: 14 }, cancel: [], tags: ['antiair', 'reversal'],
    turbo: { dmg: 1400, inv: [{ from: 1, to: 12, type: 'all' }] } }),
  c1: mv({ name: 'Ginga do Sir', startup: 16, active: 4, recovery: 18, box: bx(30, 230, 240, 150), dmg: 950, hitstun: 24, push: [170, 120], anim: ['backdash', 'punchH'],
    motion: [{ from: 1, to: 7, vx: -13 }, { from: 9, to: 17, vx: 17 }], inv: [{ from: 1, to: 8, type: 'throw' }, { from: 2, to: 8, type: 'upper' }], tags: ['mid', 'advance'] }),
  c2: mv({ name: 'Voadora Nacional', startup: 12, active: 8, recovery: 14, box: bx(20, 60, 240, 210), dmg: 900, launch: [9, 16], anim: ['prejump', 'jKick'],
    motion: [{ from: 6, to: 20, vx: 14 }, { from: 6, to: 8, vy: 19 }], flags: { landEnds: true, landRecovery: 10 }, tags: ['mid', 'advance'] }),
  SA1: mv({ name: 'Explosão de tinta', btn: 'X', startup: 9, active: 20, recovery: 38, anim: ['superWind', 'burst'], fx: 'burst', cost: { super: 1000 },
    hits: [{ from: 10, to: 12, box: bx(-240, 0, 480, 500), dmg: 700, hitstun: 30, launch: [0, 22] }, { from: 22, to: 26, box: bx(-320, 0, 640, 620), dmg: 1300, launch: [12, 28], kd: 'hard' }],
    inv: [{ from: 1, to: 14, type: 'all' }], tags: ['super'] }),
  // Pinta o adversário com o pincel e joga ele para dentro de uma tela.
  SA3: mv({ name: 'Obra-Prima', btn: 'X', startup: 10, active: 52, recovery: 40, anim: ['castWind', 'flurry'], fx: 'paint', cost: { super: 3000 },
    hits: [{ from: 11, to: 14, box: bx(20, 120, 330, 320), dmg: 600, hitstun: 70, push: [0, 40] }, ...[0, 1, 2, 3].map((i) => ({ from: 20 + i * 7, to: 21 + i * 7, box: bx(0, 60, 420, 440), dmg: 350, hitstun: 60, push: [0, 10] })), { from: 58, to: 62, box: bx(0, 0, 460, 560), dmg: 2300, launch: [15, 30], kd: 'hard' }],
    inv: [{ from: 1, to: 62, type: 'all' }], motion: [{ from: 6, to: 12, vx: 12 }], tags: ['super', 'big'] }),
};

const SPECIALS = ['5S', '6S', '2S', '4S', 'c1', 'c2'];

// Nomes dos golpes conforme a prancheta de sprites
moves['5L'].name = 'Pincelada';
moves['5M'].name = 'Pincelada Larga';

export default {
  id: 'franco',
  name: 'FRANCO THE SIR!',
  shortName: 'FRANCO',
  style: 'Equilibrado',
  mechName: 'COMPASSO',
  mechDesc: 'Acerte dois especiais diferentes. Use um terceiro diferente antes que o Compasso expire para soltar o Final turbinado sem gastar Ginga.',
  colors: { skin: '#b9794c', top: '#d7b18e', top2: '#f2c318', bottom: '#39323e', accent: '#f321a5', hair: '#1c1512', shoe: '#f0f0f0' },
  look: { hair: 'cap', weapon: 'camera', sleeves: 'short', pants: 'long' },
  walkF: 7.2, walkB: 5.5, jumpScale: 1, hpScale: 1.16,
  moves,
  // Qual tira do kit de sprites cada animação usa (production/sprites/final/franco)
  spriteAlias: {},
  spriteProfile: 'twelve-frame',
  spriteFxProfile: 'twelve-frame',
  spriteFacingPacks: { right: 'franco', left: 'franco-esquerda' },
  spriteScale: .768,
  spriteBodyMaxDecoded: 4,
  spriteFxMaxDecoded: 4,
  spriteWarmAll: false,
  spritePushSteps: true,
  spriteWarmupByPack: { franco: { names: ['parado','andar','andar-tras','recuo'] },
    'franco-esquerda': { names: ['parado','andar','andar-tras','recuo'] } },
  spriteWalkDrawings: francoWalk,
  spriteCycleFrames: { andar: francoWalk.length, 'andar-tras': 34, correr: 24 },
  spriteStatePhases: true,
  spriteRecovery: true,
  spritePhasedMoves: Object.keys(moves),
  spriteTurboMoves: Object.keys(moves).filter(key => moves[key].turbo),
  mech: {
    init(f) {
      f.res = { notes: [], noteT: 0, finale: false };
    },
    tick(st, f) {
      if (f.res.noteT > 0 && --f.res.noteT === 0) f.res.notes = [];
    },
    modifyMove(f, m, key) {
      f.res.finale = false;
      if (SPECIALS.includes(key) && f.res.notes.length >= 2 && !f.res.notes.includes(key)) {
        f.res.finale = true;
        return f.ch.moves[key].turbo || m;
      }
      return m;
    },
    onMoveStart(st, f, m, key) {
      if (f.res.finale) {
        f.res.notes = [];
        f.res.noteT = 0;
        st.events.push({ t: 'finale', side: f.side, x: f.x });
      }
    },
    note(f) {
      const key = f.moveKey;
      if (!SPECIALS.includes(key) || f.res.finale || f.res.notes.includes(key)) return;
      f.res.notes.push(key);
      f.res.noteT = NOTE_WINDOW;
    },
    onHit(st, f, d, h, src) {
      if (f.moveKey === 'SA3' && src.type === 'move') st.events.push(h.launch ? { t: 'canvas', x: d.x } : { t: 'splat', x: d.x, y: 260 });
      if (src.type === 'move') this.note(f);
    },
    onBlocked(st, f, d, h, src) {
      if (src.type === 'move') this.note(f);
    },
    dmgMul(f, h, src) {
      return f.res.finale && src.type === 'move' && src.m.type === 'special' ? FINALE_DMG : 1;
    },
    // CPU: alterna os especiais para fechar o Compasso e aperta a Pressão Nacional
    aiPlan(st, f, o, dist, rnd) {
      if (dist < 230 && rnd() < 0.12) return { tag: '2S', seq: [{ y: -1, n: 1 }, { y: -1, S: 1, n: 2 }, { n: 10 }, { S: 1, n: 2 }, { n: 2 }, { S: 1, n: 2 }, { n: 2 }, { S: 1, n: 2 }] };
      if (dist > 420 && dist < 700 && rnd() < 0.1) return { tag: 'dash', seq: [{ x: 1, n: 1 }, { n: 1 }, { x: 1, n: 8 }] };
      return null;
    },
    hud(f) {
      return { label: 'COMPASSO', pips: 2, value: f.res.notes.length, ready: f.res.notes.length >= 2, readyText: 'FINAL!' };
    },
  },
  ai: { aggression: 0.6, block: 0.5, antiAir: 0.6, range: 'mid' },
};

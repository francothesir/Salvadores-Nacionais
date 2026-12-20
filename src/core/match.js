import { SYS } from '../data/system.js';
import { EMPTY_INPUT, feed } from './input.js';
import { createFighter, updateFighter, setState, emit } from './fighter.js';
import { resolveCombat } from './combat.js';
import { updateEntities } from './entities.js';

/** Gerador de números pseudoaleatórios com semente (determinístico). */
export function makeRng(seed) {
  let a = seed >>> 0;
  const rng = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.getState = () => a;
  rng.setState = value => { a = value >>> 0; };
  return rng;
}

/**
 * Cria uma luta.
 * @param {object} o { chars: [fichaP1, fichaP2], seed, training }
 */
export function createMatch(o) {
  const mid = SYS.STAGE_W / 2;
  const st = {
    f: [createFighter(o.chars[0], 0, mid - SYS.START_GAP / 2), createFighter(o.chars[1], 1, mid + SYS.START_GAP / 2)],
    ents: [],
    events: [],
    nextId: 1,
    frame: 0,
    freeze: 0,
    phase: 'intro',
    pf: 0,
    round: 1,
    timer: SYS.ROUND_SECONDS * SYS.FPS,
    winner: null,
    roundWinner: null,
    training: !!o.training,
    initialChars: [...o.chars],
    dmgMul: o.dmgMul || [1, 1], // multiplicador do dano causado por cada lado (dificuldade)
    rng: makeRng(o.seed ?? 1),
  };
  return st;
}

function resetRound(st) {
  const mid = SYS.STAGE_W / 2;
  const old = st.f;
  st.f = st.initialChars.map((ch, i) => createFighter(ch, i, mid + (i ? 1 : -1) * SYS.START_GAP / 2));
  st.f.forEach((f, i) => {
    f.rounds = old[i].rounds;
    f.super = old[i].super;
    f.alt = old[i].alt;
  });
  st.ents = [];
  st.timer = SYS.ROUND_SECONDS * SYS.FPS;
  st.phase = 'intro';
  st.pf = 0;
  st.round++;
  st.roundWinner = null;
}

/** A lethal hit starts a fresh practice attempt, including character forms and input buffers. */
export function resetTraining(st) {
  if (!st.training) return false;
  resetRound(st);
  st.round = 1;
  st.phase = 'fight';
  st.freeze = 0;
  for (const f of st.f) { f.rounds = 0; f.super = SYS.SUPER.max; }
  emit(st, { t: 'trainingReset' });
  return true;
}

/** Golpes proibidos (Carimbo de Decreto): os botões e o pulo proibidos não chegam ao lutador. */
export const BAN_LABEL = { S: 'ESPECIAIS', X: 'SUPER', jump: 'PULO' };
function banInput(f, inp) {
  const ban = f.status.ban;
  if (!ban) return inp;
  if (ban.what === 'jump') return inp.y > 0 ? { ...inp, y: 0 } : inp;
  return inp[ban.what] ? { ...inp, [ban.what]: 0 } : inp;
}

function bodies(st) {
  const [a, b] = st.f;
  const P = SYS.BODY.push;
  const solid = (f) => f.state !== 'thrown' && f.state !== 'throwing' && f.state !== 'knockdown' && f.state !== 'techroll' && f.state !== 'ko' && !(f.state === 'attack' && f.move.flags.phase && f.sf > f.move.startup && f.sf <= f.move.startup + f.move.active + 2);
  if (solid(a) && solid(b) && Math.abs(a.y - b.y) < 260) {
    const d = b.x - a.x;
    const ov = P - Math.abs(d);
    if (ov > 0) {
      const s = d === 0 ? (a.side === 0 ? 1 : -1) : Math.sign(d);
      a.x -= (s * ov) / 2;
      b.x += (s * ov) / 2;
    }
  }
  const lo = SYS.WALL_PAD;
  const hi = SYS.STAGE_W - SYS.WALL_PAD;
  for (const f of st.f) f.x = Math.max(lo, Math.min(hi, f.x));
  // Depois de encostar na parede, quem sobrou em cima do outro é empurrado de volta
  if (solid(a) && solid(b) && Math.abs(a.y - b.y) < 260) {
    const d = b.x - a.x;
    const ov = P - Math.abs(d);
    if (ov > 0) {
      const s = d === 0 ? 1 : Math.sign(d);
      if (a.x <= lo + 1 || a.x >= hi - 1) b.x += s * ov;
      else a.x -= s * ov;
    }
  }
  const dist = Math.abs(a.x - b.x);
  if (dist > SYS.MAX_DIST) {
    const ex = (dist - SYS.MAX_DIST) / 2;
    const s = Math.sign(b.x - a.x);
    a.x += s * ex;
    b.x -= s * ex;
  }
}

function meters(st) {
  const G = SYS.GINGA;
  for (const f of st.f) {
    if (f.burnout) {
      f.ginga += G.burnoutRegen;
      if (f.ginga >= G.max) {
        f.ginga = G.max;
        f.burnout = false;
        emit(st, { t: 'recover', side: f.side });
      }
    } else if (f.gingaPause > 0) f.gingaPause--;
    else if (f.state !== 'guard') f.ginga = Math.min(G.max, f.ginga + G.regen);
    if (f.status.invuln > 0) f.status.invuln--;
    if (f.status.banished > 0 && --f.status.banished === 0) {
      // volta para a realidade caindo do céu (não letal: nunca zera o último 1 HP sem KO)
      f.hp = Math.max(1, f.hp - (f.status.banishDmg || 1200));
      setState(f, 'air_hit');
      f.y = 620;
      f.vy = -4;
      f.vx = 0;
      f.kd = 'hard';
      f.juggleLock = true;
      emit(st, { t: 'pop', str: 'RECONTRATADO… NA MARRA!', x: f.x, y: 700, color: '#ffcf2a', size: 40 });
      emit(st, { t: 'unbanish', side: f.side, x: f.x });
    }
    if (f.status.ban && --f.status.ban.t <= 0) {
      f.status.ban = null;
      emit(st, { t: 'pop', str: 'LIBERADO!', x: f.x, y: 560, color: '#7dff8a', size: 36 });
    }
    f.ch.mech?.tick?.(st, f, st.f[1 - f.side]);
    if (st.training) {
      const o = st.f[1 - f.side];
      if (f.comboHits === 0 && f.state !== 'ko') f.hp = Math.min(f.maxHp, f.hp + 60);
      if (o.comboHits === 0) f.super = Math.min(SYS.SUPER.max, f.super + 6);
    }
  }
}

/**
 * Avança a luta um quadro.
 * @param {object} st estado da luta
 * @param {object} in0 entrada do jogador 1
 * @param {object} in1 entrada do jogador 2
 */
export function step(st, in0 = EMPTY_INPUT, in1 = EMPTY_INPUT) {
  st.events = [];
  st.frame++;
  st.pf++;
  const live = st.phase === 'fight';
  const ins = live ? [in0, in1] : [EMPTY_INPUT, EMPTY_INPUT];
  const [a, b] = st.f;

  if (st.freeze > 0) {
    st.freeze--;
    feed(a.buf, ins[0], a.face, true);
    feed(b.buf, ins[1], b.face, true);
    return st;
  }
  st.f.forEach((f, i) => feed(f.buf, banInput(f, ins[i]), f.face, f.hitstop > 0));
  st.f.forEach((f, i) => {
    if (f.hitstop > 0) f.hitstop--;
    else updateFighter(st, f, st.f[1 - i]);
  });
  bodies(st);
  updateEntities(st);
  resolveCombat(st);
  meters(st);

  if (st.phase === 'intro') {
    if (st.pf >= SYS.INTRO_FRAMES) {
      st.phase = 'fight';
      st.pf = 0;
      emit(st, { t: 'fight' });
    }
  } else if (st.phase === 'fight') {
    if (!st.training) st.timer--;
    const dead = st.f.filter((f) => f.hp <= 0);
    if (st.training) {
      if (dead.length) resetTraining(st);
    } else if (dead.length || st.timer <= 0) {
      let w = null;
      if (dead.length === 1) w = 1 - dead[0].side;
      else if (!dead.length) {
        const ra = a.ch.timeoutHealth?.(a) ?? a.hp / a.maxHp;
        const rb = b.ch.timeoutHealth?.(b) ?? b.hp / b.maxHp;
        w = ra > rb ? 0 : rb > ra ? 1 : null;
        emit(st, { t: 'timeup' });
      }
      st.roundWinner = w;
      if (w === null) st.f.forEach((f) => f.rounds++);
      else st.f[w].rounds++;
      st.phase = 'ko';
      st.pf = 0;
    }
  } else if (st.phase === 'ko') {
    if (st.pf === 70 && st.roundWinner !== null) {
      const w = st.f[st.roundWinner];
      if (w.y <= 0 && w.hp > 0) setState(w, 'win');
    }
    if (st.pf >= SYS.KO_FRAMES) {
      const need = SYS.ROUNDS_TO_WIN;
      if (a.rounds >= need || b.rounds >= need) {
        st.phase = 'over';
        st.winner = a.rounds > b.rounds ? 0 : b.rounds > a.rounds ? 1 : null;
        emit(st, { t: 'over', winner: st.winner });
      } else {
        resetRound(st);
        emit(st, { t: 'round', n: st.round });
      }
    }
  }
  return st;
}

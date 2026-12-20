import { SYS } from '../data/system.js';
import { bodyContact, strikeBox } from './contact.js';
import { take } from './input.js';
import { hurtbox, worldBox, overlap, invulnTo, isNeutral, setState, toNeutral, enterBurnout, emit, startMove } from './fighter.js';

const atWall = (f) => f.x <= SYS.WALL_PAD + 4 || f.x >= SYS.STAGE_W - SYS.WALL_PAD - 4;

/** O defensor está defendendo um golpe que vem da posição attX? */
export function isBlocking(def, attX, guard) {
  if (guard === 'unblock' || guard === 'throw') return false;
  const g = !!def.buf.cur.G;
  // no ar, a defesa segura um golpe por pulo: o seguinte quebra a guarda
  if (def.y > 0) return g && !def.burnout && !def.airBlocked && (def.state === 'air' || def.state === 'blockstun');
  if (!(isNeutral(def) || def.state === 'blockstun' || def.state === 'guard')) return false;
  const dir = Math.sign(attX - def.x) || def.face;
  if (!g && def.buf.cur.x !== -dir) return false; // sem o botão, segurar para trás também defende
  const crouch = def.buf.down;
  if (guard === 'low' && !crouch) return false;
  if (guard === 'high' && crouch) return false;
  return true;
}

function applyEffects(st, att, def, effects, blocked) {
  for (const e of effects) {
    if (blocked && !e.onBlock) continue;
    if (e.t === 'frost') {
      def.status.frost += e.n || 1;
      def.status.frostT = 300;
      if (def.status.frost >= 3 && def.y <= 0 && def.hp > 0 && !blocked) {
        def.status.frost = 0;
        setState(def, 'frozen');
        def.stun = e.freeze || 80;
        emit(st, { t: 'freeze', side: def.side, x: def.x });
      }
      def.status.frost = Math.min(def.status.frost, 2 + (blocked ? 0 : 1));
    } else if (e.t === 'ban') {
      // Carimbo de Decreto: proíbe um tipo de golpe por um tempo (cada carimbo troca a proibição)
      const order = e.cycle || ['S', 'jump', 'X'];
      const what = order[(def.status.banN = ((def.status.banN ?? -1) + 1)) % order.length];
      def.status.ban = { what, t: e.frames || 240 };
      emit(st, { t: 'ban', side: def.side, what, x: def.x });
    } else if (e.t === 'banish') {
      // You're Fired!: o rival some da realidade por um tempo e cai de volta tomando dano
      if (def.hp > 0) {
        setState(def, 'frozen');
        def.stun = e.frames || 120;
        def.status.banished = e.frames || 120;
        def.status.banishDmg = e.dmg || 1200;
        def.y = 0;
        emit(st, { t: 'banish', side: def.side, x: def.x });
      }
    } else if (e.t === 'trap') {
      // Cela: o rival fica preso, sem poder agir, até o fim do golpe
      if (def.y <= 0 && def.hp > 0) {
        setState(def, 'frozen');
        def.stun = e.frames || 60;
        emit(st, { t: 'trap', side: def.side, x: def.x });
      }
    } else if (e.t === 'dazzle') {
      def.status.dazzle = e.n || 120;
      emit(st, { t: 'dazzle', side: def.side, x: def.x });
    }
  }
}

// Shared modifiers apply equally to direct hits, chip and armored damage.
// Scaling/counter/guts are hit-only; blocking never creates a damage combo.
function damageFactor(st, att, def, h, src) {
  return (st.dmgMul?.[att.side] ?? 1)
    * (att.ch.mech?.dmgMul?.(att, h, src) ?? 1)
    * (def.ch.mech?.dmgTakenMul?.(st, def, att, h, src) ?? 1);
}

/**
 * Aplica um acerto do atacante no defensor.
 * @returns {'hit'|'block'|'parry'|'perfect'|'armor'|'miss'}
 */
export function applyHit(st, att, def, h, src) {
  const G = SYS.GINGA;
  const isProj = src.type === 'proj';
  const attX = isProj ? src.x - (src.ent.dir || 0) * 10 : att.x;
  const kind = isProj ? 'proj' : 'strike';
  if (invulnTo(def, kind, !isProj && att.y > 0, h.guard)) return 'miss';
  const dir = Math.sign(def.x - attX) || att.face;
  const hx = isProj ? src.x : (att.x + def.x) / 2 + att.face * 30;
  const hy = isProj ? src.ent.y + src.ent.h / 2 : def.y + (h.box ? Math.min(h.box.y + h.box.h / 2, 420) : 250);
  const impact = src.contact ? { contact: src.contact } : {};
  const stopA = (n) => { if (!isProj) att.hitstop = Math.max(att.hitstop, n); };
  // projéteis de super (discos, ambulância, cães) contam como super
  const srcMove = isProj ? att.ch.moves[src.ent.moveKey] : src.m;
  const super_ = srcMove?.type === 'super';
  const bigSuper = super_ && (srcMove.cost?.super || 0) >= 3 * SYS.SUPER.stock;

  // Contra-ataque (golpes com janela de contragolpe)
  const ctrWin = def.state === 'attack' && def.move.flags.counter;
  if (ctrWin && !isProj && !super_ && def.sf >= ctrWin.from && def.sf <= ctrWin.to) {
    att.connected = 'block';
    stopA(SYS.HITSTOP.H + 6);
    emit(st, { t: 'parry', side: def.side, x: hx, y: hy, ...impact });
    startMove(st, def, ctrWin.into);
    return 'armor';
  }

  // Blindagem
  if (def.state === 'attack' && def.move.armor && def.armorLeft > 0 && def.sf >= def.move.armor.from && def.sf <= def.move.armor.to && !super_) {
    def.armorLeft--;
    def.hp = Math.max(1, def.hp - Math.round(h.dmg * 0.5 * damageFactor(st, att, def, h, src)));
    stopA(h.stop);
    def.hitstop = h.stop;
    if (!isProj) att.connected = 'block';
    emit(st, { t: 'armor', side: def.side, x: hx, y: hy, ...impact });
    return 'armor';
  }

  // Defesa
  if (isBlocking(def, attX, h.guard)) {
    const crouch = def.buf.down;
    const inAir = def.y > 0;
    // Defesa perfeita: apertar o botão de defesa nos últimos quadros antes do golpe
    if (!def.burnout && def.buf.gHeld > 0 && def.buf.gHeld <= G.perfectWindow) {
      def.ginga = Math.min(G.max, def.ginga + G.pip);
      if (!isProj) att.connected = 'block';
      stopA(SYS.HITSTOP.H + G.perfectFreeze);
      def.hitstop = 4;
      if (!inAir) {
        setState(def, 'guard');
        def.crouchBlock = crouch;
        def.face = -dir;
      }
      emit(st, { t: 'perfect', side: def.side, x: hx, y: hy, ...impact });
      return 'perfect';
    }
    setState(def, 'blockstun');
    def.crouchBlock = crouch;
    def.pushblocked = false;
    if (inAir) def.airBlocked = true;
    def.stun = h.blockstun + (def.burnout ? G.burnoutBlockstun : 0);
    def.face = -dir;
    const chip = def.burnout ? Math.max(h.chip, SYS.CHIP) : h.chip;
    if (chip > 0) def.hp = Math.max(def.burnout ? 0 : 1, def.hp - Math.round(h.dmg * chip * damageFactor(st, att, def, h, src)));
    if (!def.burnout) {
      def.ginga -= h.ginga * (inAir ? G.airGuard : 1);
      def.gingaPause = G.blockPause;
      if (def.ginga <= 0) enterBurnout(st, def);
    }
    if (atWall(def) && !isProj) att.pushV = (-dir * h.push[1]) / 5;
    else def.pushV = (dir * h.push[1]) / 5;
    const stop = Math.max(2, h.stop + SYS.HITSTOP.block);
    stopA(stop);
    def.hitstop = stop;
    if (!isProj) att.connected = 'block';
    att.super = Math.min(SYS.SUPER.max, att.super + h.dmg * SYS.SUPER.perDmgDealt * 0.5);
    applyEffects(st, att, def, h.effects, true);
    att.ch.mech?.onBlocked?.(st, att, def, h, src);
    emit(st, { t: 'block', side: def.side, x: hx, y: hy, ...impact, power: src.m?.btn || 'S' });
    if (def.hp <= 0) ko(st, att, def, dir);
    return 'block';
  }

  // Acerto
  let ctr = null;
  if (def.state === 'attack') ctr = def.sf > def.move.startup + def.move.active ? 'punish' : 'counter';
  else if (def.state === 'throwEnd') ctr = 'punish';
  if (def.status.dazzle > 0) {
    ctr = ctr || 'counter';
    def.status.dazzle = 0;
  }
  let scale = SYS.SCALING[Math.min(def.comboHits, SYS.SCALING.length - 1)];
  if (super_) scale = Math.max(scale, bigSuper ? SYS.SUPER.bigMinScale : SYS.SUPER_MIN_SCALE);
  const frac = def.hp / def.maxHp;
  const guts = (SYS.GUTS.find(([limit]) => frac <= limit) || [0, 1])[1];
  // dmgTakenMul: o defensor pode reduzir o dano que recebe (0 = só 1 de dano)
  const mul = (bigSuper ? SYS.SUPER.bigDmg : 1) * guts * (ctr ? SYS.COUNTER.dmg : 1) * damageFactor(st, att, def, h, src);
  const dmg = Math.max(1, Math.round(h.dmg * scale * mul));
  const wasAir = def.y > 0 || def.state === 'air_hit';
  if (wasAir && def.airBlocked && def.buf.cur.G) emit(st, { t: 'pop', str: 'GUARDA QUEBRADA!', x: def.x, y: def.y + 420, color: '#ff5a4a', size: 46 });
  att.thrownN = 0;
  const DZ = SYS.DIZZY_METER;
  if (def.dizzyImmune <= 0 && def.state !== 'dizzy') {
    def.dizzyM = Math.min(DZ.max, def.dizzyM + dmg);
    def.dizzyT = DZ.decayDelay;
  }
  const wasCrouch = hurtbox(def) === SYS.BODY.crouch;
  def.hp -= dmg;
  if (def.comboHits === 0) def.comboSerial++;
  def.comboHits++;
  def.comboDmg += dmg;
  def.face = wasAir ? def.face : -dir;
  def.pushV = 0;
  let stun = h.hitstun + (ctr === 'counter' ? SYS.COUNTER.stun : ctr === 'punish' ? SYS.COUNTER.punishStun : 0);
  if (!isProj && att.rushBonus > 0 && src.m.type === 'normal') stun += SYS.RUSH.bonusStun;

  att.super = Math.min(SYS.SUPER.max, att.super + (super_ ? 0 : dmg * SYS.SUPER.perDmgDealt));
  def.super = Math.min(SYS.SUPER.max, def.super + dmg * SYS.SUPER.perDmgTaken);
  if (!att.burnout) att.ginga = Math.min(G.max, att.ginga + G.onHitGain);

  let transformed = false;
  if (def.hp <= 0) {
    transformed = ko(st, att, def, dir);
  } else if (h.crumple && !wasAir) {
    setState(def, 'crumple');
  } else if (wasAir || h.launch) {
    const L = h.launch || [5, 17];
    setState(def, 'air_hit');
    def.vx = dir * L[0];
    def.vy = L[1] * Math.max(0.55, 1 - 0.07 * def.juggle);
    def.y = Math.max(def.y, 1);
    def.juggle += h.juggle;
    def.kd = h.kd || 'soft';
    if (def.juggle >= SYS.JUGGLE_MAX) def.juggleLock = true;
  } else if (def.dizzyM >= DZ.max) {
    // Tontura: fica indefeso por um tempo e depois ganha imunidade a ficar tonto de novo
    setState(def, 'dizzy');
    def.stun = SYS.DIZZY;
    def.dizzyM = 0;
    def.dizzyImmune = DZ.immune;
    emit(st, { t: 'dizzy', side: def.side, x: def.x });
  } else {
    setState(def, 'hitstun');
    def.stun = stun;
    def.crouchBlock = wasCrouch;
    if (h.pull) def.pushV = (-dir * h.pull) / 5;
    else if (atWall(def) && !isProj) att.pushV = (-dir * h.push[0]) / 5;
    else def.pushV = (dir * h.push[0]) / 5;
  }
  stopA(h.stop);
  def.hitstop = h.stop;
  if (!isProj) att.connected = 'hit';
  if (def.hp > 0 && !transformed) applyEffects(st, att, def, h.effects, false);
  att.ch.mech?.onHit?.(st, att, def, h, src);
  def.ch.mech?.onGotHit?.(st, def, att, h);
  emit(st, { t: 'hit', side: att.side, key: isProj ? src.ent.moveKey : att.moveKey, ...(isProj ? { kind: src.ent.kind } : {}), x: hx, y: hy, ...impact, power: src.m?.btn || 'S', ctr, dmg, combo: def.comboHits, launch: wasAir || !!h.launch, super: super_ });
  return 'hit';
}

function ko(st, att, def, dir) {
  // beforeKo: um chefe pode se recusar a cair (ex.: a segunda fase do Djabo)
  if (def.ch.mech?.beforeKo?.(st, def, att)) return true;
  def.hp = 0;
  setState(def, 'ko');
  def.vx = dir * 9;
  def.vy = 24;
  def.y = Math.max(def.y, 1);
  emit(st, { t: 'ko', side: def.side, x: def.x });
  return false;
}

function startThrow(st, att, def, h, m) {
  att.connected = 'hit';
  att.throwDmg = h.dmg;
  def.techable = m.type === 'throw' && def.state !== 'attack';
  setState(att, 'throwing');
  att.throwDir = att.buf.back ? -1 : 1;
  setState(def, 'thrown');
  def.vx = 0;
  def.pushV = 0;
  def.x = att.x + att.face * 105;
  emit(st, { t: 'grab', side: att.side, x: (att.x + def.x) / 2, y: 300 });
}

function updateThrow(st, att, def) {
  const T = SYS.THROW;
  if (def.state !== 'thrown') return toNeutral(att);
  if (def.techable && att.sf <= T.tech && take(def.buf, 'T')) {
    setState(att, 'tech');
    setState(def, 'tech');
    att.pushV = -att.face * 26;
    def.pushV = att.face * 26;
    emit(st, { t: 'tech', x: (att.x + def.x) / 2, y: 300 });
    return;
  }
  if (att.sf < T.hold) return;
  const back = att.throwDir < 0;
  const dir = back ? -att.face : att.face;
  if (back) def.x = att.x - att.face * 90;
  const dmg = Math.round((att.throwDmg || T.dmg) * (st.dmgMul ? st.dmgMul[att.side] : 1) * (att.ch.mech?.dmgMul?.(att, null, { type: 'throw' }) || 1));
  def.hp -= dmg;
  def.comboHits = 1;
  def.comboSerial++;
  def.comboDmg = dmg;
  def.thrownN++;
  def.thrownT = SYS.THROW_PROTECT.window;
  att.super = Math.min(SYS.SUPER.max, att.super + dmg * SYS.SUPER.perDmgDealt);
  setState(att, 'throwEnd');
  if (def.hp <= 0) ko(st, att, def, dir);
  else {
    setState(def, 'air_hit');
    def.vx = dir * 10;
    def.vy = 17;
    def.y = 1;
    def.kd = 'hard';
    def.juggleLock = true;
  }
  att.hitstop = def.hitstop = SYS.HITSTOP.H;
  att.ch.mech?.onHit?.(st, att, def, att.ch.moves.throw.hits[0], { type: 'throw' });
  emit(st, { t: 'hit', side: att.side, x: def.x, y: 250, power: 'H', dmg, combo: 1, launch: true, thrown: true });
}

/** Confere todos os golpes ativos do quadro e resolve acertos e agarrões. */
export function resolveCombat(st) {
  const [a, b] = st.f;
  for (const [att, def] of [[a, b], [b, a]]) if (att.state === 'throwing') updateThrow(st, att, def);
  const pend = [];
  for (const [att, def] of [[a, b], [b, a]]) {
    if (att.state !== 'attack') continue;
    const m = att.move;
    m.hits.forEach((h, i) => {
      if (att.hitDone[i] || att.sf < h.from || att.sf > h.to) return;
      const attack = worldBox(att, strikeBox(att,h));
      const contact = h.guard === 'throw' ? null : bodyContact(attack,def);
      if (contact || h.guard === 'throw' && overlap(attack,worldBox(def,hurtbox(def)))) pend.push({ att, def, h, i, m, contact });
    });
  }
  const struck = new Set();
  for (const p of pend) {
    if (p.h.guard === 'throw') continue;
    const res = applyHit(st, p.att, p.def, p.h, { type: 'move', m: p.m, contact: p.contact });
    if (res !== 'miss') {
      p.att.hitDone[p.i] = true;
      if (res === 'hit') struck.add(p.def.side);
    }
  }
  for (const p of pend) {
    if (p.h.guard !== 'throw') continue;
    if (struck.has(p.att.side) || struck.has(p.def.side)) continue;
    if (p.att.state !== 'attack' || invulnTo(p.def, 'throw')) continue;
    p.att.hitDone[p.i] = true;
    startThrow(st, p.att, p.def, p.h, p.m);
  }
}

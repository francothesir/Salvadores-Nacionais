import { drawFighterShadow, bodyCompression } from './scene-presentation.js';
import { drawChupetinhaAttack } from './chupetinha-art.js';
import {drawZanataAttack,drawZanataStatus} from './zanata-art.js';
import { SYS } from '../data/system.js';
import { drawPacifier } from './boss-art.js';
import { worldBox } from '../core/fighter.js';
import { hurtRegions, strikeBox } from '../core/contact.js';
import { poseFor } from './poses.js';
import { drawLaranjaoIdleFallback } from './laranjao-art.js';
import { drawSprite, hasSprites, hasSpriteStrip, spriteSetId } from './sprites.js';
import { drawChapuhAttack } from './chapuh-art.js';
import { drawMajisAttack, drawMajisStatus } from './majis-art.js';
import { drawCharacterFx } from './character-fx.js';
import { drawTrunksAttack } from './trunks-art.js';
import { drawBelgaAttack } from './belga-art.js';
import { drawRyuchiAttack } from './ryuchi-art.js';
import { drawAuthoredStrikeFx } from './authored-strike-fx.js';

/**
 * Desenho provisório dos lutadores: um manequim articulado com as cores e a
 * silhueta de cada personagem. Quando os sprites finais chegarem, basta trocar
 * `drawFighter` por um desenhista de sprites: as regras do combate não mudam.
 */
const LEN = { thigh: 118, shin: 118, torso: 150, neck: 16, head: 44, ua: 76, fa: 72 };
const rad = (d) => (d * Math.PI) / 180;
const dv = (a, n) => [Math.sin(rad(a)) * n, Math.cos(rad(a)) * n];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];

/** Calcula as juntas do esqueleto (origem nos pés, y para baixo, olhando para a direita). */
export function skeleton(pose) {
  const [lean, head, aFs, aFe, aBs, aBe, lFh, lFk, lBh, lBk, rot, air, hipH] = pose;
  const leg = (h, k) => {
    const knee = dv(h, LEN.thigh);
    const foot = add(knee, dv(h + k, LEN.shin));
    return { knee, foot, ang: h + k };
  };
  const lf = leg(lFh, lFk);
  const lb = leg(lBh, lBk);
  const groundH = Math.max(lf.foot[1], lb.foot[1], 40);
  const H = groundH * (1 - air) + hipH * air;
  const hip = [0, -H];
  const up = (a, n) => [Math.sin(rad(a)) * n, -Math.cos(rad(a)) * n];
  const neck = add(hip, up(lean, LEN.torso));
  const sh = add(hip, up(lean, LEN.torso - 16));
  const headC = add(neck, up(lean + head, LEN.neck + LEN.head));
  const arm = (s, e) => {
    const elbow = add(sh, dv(s, LEN.ua));
    const hand = add(elbow, dv(s + e, LEN.fa));
    return { elbow, hand, ang: s + e };
  };
  const af = arm(aFs, aFe);
  const ab = arm(aBs, aBe);
  const J = {
    hip, neck, sh, head: headC,
    kneeF: add(hip, lf.knee), footF: add(hip, lf.foot), shinF: lf.ang,
    kneeB: add(hip, lb.knee), footB: add(hip, lb.foot), shinB: lb.ang,
    elbowF: af.elbow, handF: af.hand, foreF: af.ang,
    elbowB: ab.elbow, handB: ab.hand, foreB: ab.ang,
    lean: lean + head,
  };
  if (rot) {
    const c = Math.cos(rad(rot));
    const s = Math.sin(rad(rot));
    for (const k of Object.keys(J)) {
      if (!Array.isArray(J[k])) continue;
      const x = J[k][0] - hip[0];
      const y = J[k][1] - hip[1];
      J[k] = [hip[0] + x * c - y * s, hip[1] + x * s + y * c];
    }
    J.lean += rot;
    J.foreF += -rot;
    J.shinF += -rot;
    J.shinB += -rot;
  }
  return J;
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k);
  const g = Math.round(((n >> 8) & 255) * k);
  const b = Math.round((n & 255) * k);
  return `rgb(${r},${g},${b})`;
}

const OUT = '#120a10';
function limb(c, a, b, w, col) {
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(a[0], a[1]);
  c.lineTo(b[0], b[1]);
  c.strokeStyle = OUT;
  c.lineWidth = w + 10;
  c.stroke();
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
}
function blob(c, p, r, col, ry = r) {
  c.beginPath();
  c.ellipse(p[0], p[1], r, ry, 0, 0, Math.PI * 2);
  c.fillStyle = col;
  c.fill();
  c.strokeStyle = OUT;
  c.lineWidth = 5;
  c.stroke();
}
function shoe(c, foot, ang, col, big = false) {
  c.save();
  c.translate(foot[0], foot[1]);
  if (big) c.scale(1.7, 1.7);
  c.rotate(-rad(Math.max(-60, Math.min(60, ang))) * 0.5);
  c.beginPath();
  c.roundRect(-22, -22, 62, 26, 10);
  c.fillStyle = col;
  c.fill();
  c.strokeStyle = OUT;
  c.lineWidth = 5;
  c.stroke();
  c.restore();
}

function hair(c, J, ch, front) {
  const h = J.head;
  const col = ch.colors.hair;
  const R = LEN.head;
  const t = ch.look.hair;
  c.save();
  c.translate(h[0], h[1]);
  c.rotate(rad(J.lean));
  if (!front) {
    if (t === 'afro') blob(c, [-8, -14], R + 22, col);
    else if (t === 'curly') blob(c, [-6, -12], R + 10, col);
    else if (t === 'long') {
      blob(c, [-14, -4], R + 8, col);
      c.beginPath();
      c.moveTo(-R - 6, -10);
      c.quadraticCurveTo(-R - 34, 70, -R + 4, 150);
      c.lineTo(-10, 120);
      c.quadraticCurveTo(-30, 50, -6, 0);
      c.closePath();
      c.fillStyle = col;
      c.fill();
      c.strokeStyle = OUT;
      c.lineWidth = 5;
      c.stroke();
    } else if (t === 'dreads') {
      for (let i = 0; i < 5; i++) limb(c, [-R + 6 + i * 6, -10], [-R - 10 + i * 4, 70 + (i % 2) * 14], 9, col);
    }
  } else {
    if (t === 'spikes' || t === 'mohawk') {
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        const a = rad(i * 26 - 10);
        c.moveTo(Math.sin(a - 0.22) * R, -Math.cos(a - 0.22) * R);
        c.lineTo(Math.sin(a) * (R + 46), -Math.cos(a) * (R + 46));
        c.lineTo(Math.sin(a + 0.22) * R, -Math.cos(a + 0.22) * R);
        c.closePath();
        c.fillStyle = col;
        c.fill();
        c.strokeStyle = OUT;
        c.lineWidth = 4;
        c.stroke();
      }
    } else if (t === 'beanie' || t === 'cap' || t === 'bandana' || t === 'bucket') {
      const hc = ch.colors.hat || ch.colors.accent;
      c.beginPath();
      c.arc(0, -4, R + 4, Math.PI * 1.05, Math.PI * 1.95);
      c.closePath();
      c.fillStyle = hc;
      c.fill();
      c.strokeStyle = OUT;
      c.lineWidth = 5;
      c.stroke();
      if (t === 'cap') limb(c, [R - 8, -14], [R + 34, -8], 8, hc);
      if (t === 'bucket') limb(c, [-R - 8, -12], [R + 14, -12], 9, hc);
      if (t === 'bandana') limb(c, [-R + 2, -16], [-R - 26, 4], 7, hc);
    } else if (t === 'dreads') {
      c.beginPath();
      c.arc(0, -4, R + 3, Math.PI * 1.0, Math.PI * 1.9);
      c.closePath();
      c.fillStyle = col;
      c.fill();
      c.stroke();
    } else if (t === 'horns') {
      for (const s of [-1, 1]) limb(c, [s * 22, -R + 6], [s * 40, -R - 34], 9, ch.colors.accent);
    }
    // rosto
    c.fillStyle = OUT;
    c.beginPath();
    c.ellipse(20, -4, 4, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = OUT;
    c.beginPath();
    c.moveTo(10, -16);
    c.lineTo(30, -12);
    c.stroke();
    if (ch.look.glasses) {
      c.strokeRect(8, -14, 26, 16);
    }
  }
  c.restore();
}

function weapon(c, J, f, ch) {
  let w = ch.look.weapon;
  if (f.state === 'attack' && f.move.weapon === 'ak') w = 'ak';
  if (!w || w === 'whip' || w === 'chupeta') return;
  const h = J.handF;
  c.save();
  c.translate(h[0], h[1]);
  c.rotate(-rad(J.foreF) + Math.PI / 2);
  if (w === 'ak') {
    limb(c, [-30, 0], [130, -6], 12, '#2c2c34');
    limb(c, [-30, 0], [-62, 14], 14, '#6b4a2a');
    limb(c, [40, 4], [52, 40], 10, '#6b4a2a');
  } else if (w === 'katana') {
    const drawn = f.state === 'attack' && f.move.weapon !== 'sheath';
    limb(c, [0, 0], [drawn ? 190 : 120, drawn ? -30 : 40], 5, drawn ? '#e8f6ff' : '#2a2030');
  } else if (w === 'guitar') {
    limb(c, [-20, 0], [120, -10], 9, '#3b2a22');
    blob(c, [-34, 6], 36, ch.colors.accent, 26);
  } else if (w === 'gun') {
    limb(c, [0, -4], [46, -4], 10, '#2c2c34');
    limb(c, [4, 0], [0, 18], 9, '#2c2c34');
  } else if (w === 'spray') {
    c.fillStyle = ch.colors.accent;
    c.strokeStyle = OUT;
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(-10, -34, 22, 46, 6);
    c.fill();
    c.stroke();
  } else if (w === 'knuckle') {
    blob(c, [6, 0], 17, '#f0c040');
  } else if (w === 'camera') {
    c.fillStyle = '#22222a';
    c.strokeStyle = OUT;
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(-14, -30, 40, 28, 5);
    c.fill();
    c.stroke();
    blob(c, [8, -16], 9, '#9fd8ff');
  } else if (w === 'tridente') {
    // tridente: cabo longo e três pontas; em brasa na forma de demônio
    const hot = f.ch.form === 2;
    limb(c, [0, 60], [0, -150], 8, hot ? '#3a0e0e' : '#2a2430');
    c.strokeStyle = hot ? '#ff6a1a' : '#c9c4cf';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(-26, -150); c.lineTo(-26, -196);
    c.moveTo(0, -150); c.lineTo(0, -214);
    c.moveTo(26, -150); c.lineTo(26, -196);
    c.moveTo(-28, -150); c.lineTo(28, -150);
    c.stroke();
  } else if (w === 'bengala') {
    // bengala de madeira com castão dourado
    limb(c, [0, 0], [10, 150], 9, '#5a3a1e');
    blob(c, [0, -4], 12, '#d8b25a');
  } else if (w === 'mala') {
    // mala de viagem com alça
    c.fillStyle = '#8a5a2a';
    c.strokeStyle = OUT;
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(-6, 4, 64, 46, 6);
    c.fill();
    c.stroke();
    c.fillStyle = '#d8b25a';
    c.fillRect(-6, 22, 64, 6);
    c.beginPath();
    c.moveTo(16, 4);
    c.lineTo(16, -6);
    c.lineTo(36, -6);
    c.lineTo(36, 4);
    c.stroke();
  } else if (w === 'carimbo') {
    // carimbo de decreto: cabo de madeira e base com tinta vermelha
    limb(c, [0, 0], [0, -30], 12, '#6b4a2a');
    c.fillStyle = '#3a3036';
    c.strokeStyle = OUT;
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(-26, -4, 52, 26, 4);
    c.fill();
    c.stroke();
    c.fillStyle = '#c8102e';
    c.fillRect(-24, 16, 48, 7);
  } else if (w === 'phone') {
    c.fillStyle = '#20202a';
    c.fillRect(-6, -22, 14, 26);
  }
  c.restore();
}

function whip(c, J, f, kind = 'whip') {
  const hand = J.handF;
  let tip = [hand[0] + 40, -4];
  let ctrl = [hand[0] + 70, hand[1] / 2];
  if (f.state === 'attack' && f.move.weapon === 'whip' && f.move.hits.length) {
    const m = f.move;
    const h = m.hits.find((x) => f.sf <= x.to) || m.hits[m.hits.length - 1];
    const far = [h.box.x + h.box.w, -(h.box.y + h.box.h / 2)];
    const last = m.hits[m.hits.length - 1].to;
    if (f.sf < h.from) {
      const t = Math.max(0, (f.sf - m.startup * 0.4) / (m.startup * 0.6));
      tip = [-160 + (far[0] + 160) * t * t, hand[1] - 60 + (far[1] - hand[1] + 60) * t];
      ctrl = [hand[0] - 60 + 200 * t, hand[1] - 160];
    } else if (f.sf <= last) {
      tip = far;
      ctrl = [(hand[0] + far[0]) / 2, Math.min(hand[1], far[1]) - 50 + Math.sin(f.sf * 2.1) * 30];
    } else {
      const t = (f.sf - last) / Math.max(1, m.total - last);
      tip = [far[0] + (hand[0] + 40 - far[0]) * t, far[1] + (-4 - far[1]) * t];
      ctrl = [(hand[0] + tip[0]) / 2, hand[1] + 60 * t];
    }
  }
  const chain = kind === 'chupeta';
  for (const [w, col] of chain ? [[11, OUT], [5, '#c9c4cf']] : [[9, OUT], [4, '#7a4a2a']]) {
    c.beginPath();
    c.moveTo(hand[0], hand[1]);
    c.quadraticCurveTo(ctrl[0], ctrl[1], tip[0], tip[1]);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.lineCap = 'round';
    if (chain) c.setLineDash([10, 6]);
    c.stroke();
    c.setLineDash([]);
  }
  if (chain) drawPacifier(c, tip[0], tip[1], 1);
}

let glowLayer = null;
/** Desenha `draw` numa camada do tamanho do lutador e aplica o brilho uma vez só. */
function withGlow(c, f, tint, draw) {
  // O contexto já está na origem do lutador (pé no chão): a área é local.
  const m = c.getTransform();
  const left = -560, top = -980, right = 560, bottom = 120;
  const pts = [[left, top], [right, top], [left, bottom], [right, bottom]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const W = c.canvas?.width || 1920, H = c.canvas?.height || 1080;
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map(p => p[0])) - 40)), x1 = Math.min(W, Math.ceil(Math.max(...pts.map(p => p[0])) + 40));
  const y0 = Math.max(0, Math.floor(Math.min(...pts.map(p => p[1])) - 40)), y1 = Math.min(H, Math.ceil(Math.max(...pts.map(p => p[1])) + 40));
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0 || typeof document === 'undefined') {
    c.shadowColor = tint; c.shadowBlur = 34;
    const out = draw(c);
    c.shadowBlur = 0;
    return out;
  }
  if (!glowLayer || glowLayer.width < w || glowLayer.height < h) {
    glowLayer = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(Math.max(w, glowLayer?.width || 0), Math.max(h, glowLayer?.height || 0)) : Object.assign(document.createElement('canvas'), { width: Math.max(w, glowLayer?.width || 0), height: Math.max(h, glowLayer?.height || 0) });
  }
  const g = glowLayer.getContext('2d');
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
  g.globalAlpha = 1;
  const out = draw(g);
  // Os efeitos depois do corpo herdavam o estado de traço do boneco.
  for (const k of ['lineCap', 'lineJoin', 'lineWidth', 'strokeStyle', 'fillStyle']) c[k] = g[k];
  g.restore();
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.shadowColor = tint;
  c.shadowBlur = 34;
  c.drawImage(glowLayer, 0, 0, w, h, x0, y0, w, h);
  c.restore();
  return out;
}

/**
 * Desenha um lutador.
 * @param {CanvasRenderingContext2D} c contexto já transladado pela câmera
 * @param {object} f lutador
 * @param {number} frame quadro global (para animações cíclicas)
 */
export function drawFighter(c, f, frame, options = {}) {
  const ch = f.ch;
  const col = ch.colors;
  const { pose, flip, tint } = poseFor(f, frame);
  const J = skeleton(pose);
  const gy = SYS.GROUND_Y;
  const shake = f.hitstop > 0 && ['hitstun', 'air_hit', 'crumple', 'blockstun', 'ko'].includes(f.state) ? (frame % 2 ? 5 : -5) : 0;

  // Height/pose-aware contact shadow; false clones retain their intentional clue.
  drawFighterShadow(c, f, options.presentation);

  c.save();
  const presentation = options.presentation;
  c.translate((presentation?.x ?? f.x) + shake, gy - (presentation?.y ?? f.y));
  if (presentation) {
    c.translate(0, presentation.pivotY || 0);
    c.rotate(presentation.rotation || 0);
    c.scale(presentation.scaleX ?? 1, presentation.scaleY ?? 1);
    c.translate(0, -(presentation.pivotY || 0));
  }
  c.scale(f.face * (flip && !((ch.spriteStatePhases || ch.spriteProfile === 'six-frame' || ch.spriteProfile === 'ten-frame' || ch.spriteProfile === 'twelve-frame') && hasSprites(spriteSetId(f))) ? -1 : 1), 1);
  const look = ch.look;
  const sleeve = look.sleeves === 'long' ? col.top : null;
  const upper = look.sleeves === 'none' ? col.skin : col.top;
  const shin = look.pants === 'shorts' ? col.skin : col.bottom;
  const dark = 0.72;

  const drawBody = (c) => {
    drawZanataStatus(c, f, frame);
    const sprite = drawSprite(c, f, frame, options.presentation) || drawLaranjaoIdleFallback(c, f, frame);
    if (!sprite) {
    hair(c, J, ch, false);
    // braço e perna de trás
    limb(c, J.sh, J.elbowB, 30, shade(upper, dark));
    limb(c, J.elbowB, J.handB, 26, shade(sleeve || col.skin, dark));
    blob(c, J.handB, 17, shade(col.skin, dark));
    limb(c, J.hip, J.kneeB, 44, shade(col.bottom, dark));
    limb(c, J.kneeB, J.footB, 36, shade(shin, dark));
    shoe(c, J.footB, J.shinB, shade(col.shoe, dark), look.bigBoots);
    // tronco
    blob(c, J.hip, 40, col.bottom);
    limb(c, J.hip, J.neck, 84, col.top);
    for (const [a, b, sc] of look.stripes || []) {
      const p = (t) => [J.hip[0] + (J.neck[0] - J.hip[0]) * t, J.hip[1] + (J.neck[1] - J.hip[1]) * t];
      c.lineCap = 'butt';
      c.beginPath();
      c.moveTo(...p(a));
      c.lineTo(...p(b));
      c.strokeStyle = sc;
      c.lineWidth = 84;
      c.stroke();
    }
    // perna da frente
    limb(c, J.hip, J.kneeF, 46, col.bottom);
    limb(c, J.kneeF, J.footF, 38, shin);
    shoe(c, J.footF, J.shinF, col.shoe, look.bigBoots);
    // cabeça
    blob(c, J.head, LEN.head, col.skin);
    hair(c, J, ch, true);
    // braço da frente
    if (look.weapon === 'whip' || look.weapon === 'chupeta') whip(c, J, f, look.weapon);
    limb(c, J.sh, J.elbowF, 32, upper);
    limb(c, J.elbowF, J.handF, 28, sleeve || col.skin);
    blob(c, J.handF, 19, col.skin);
    weapon(c, J, f, ch);
    } else if (!['zanata', 'chupetinha'].includes(ch.id) && (look.weapon === 'whip' || look.weapon === 'chupeta')) whip(c, J, f, look.weapon);
    return sprite;
  };
  // Brilho de armadura/atordoamento: um único desfoque sobre o corpo inteiro. Com
  // shadowBlur direto, cada membro do boneco ganhava o próprio desfoque (~30 por quadro).
  c.save();
  if (options.lighting && 'filter' in c) c.filter = options.lighting.filter;
  const compression = bodyCompression(f);
  c.scale(compression.x, compression.y);
  const sprite = tint ? withGlow(c, f, tint, drawBody) : drawBody(c);
  c.restore();

  // rastro do golpe; as novas tiras usam os efeitos separados de tinta.
  if (sprite) drawMajisStatus(c, f, frame);
  const artEffect = sprite && (drawAuthoredStrikeFx(c, f) || drawChupetinhaAttack(c, f) || drawZanataAttack(c, f) || drawChapuhAttack(c, f) || drawMajisAttack(c, f) || drawTrunksAttack(c, f) || drawBelgaAttack(c, f) || drawRyuchiAttack(c, f) || drawCharacterFx(c, f));
  if (!artEffect && f.state === 'attack' && f.move.weapon !== 'whip') {
    const kind = f.move.fx;
    for (const h of f.move.hits) {
      if (f.sf < h.from || f.sf > h.to + 1) continue;
      const b = h.box;
      if (sprite && ch.spriteProfile === 'ten-frame' && hasSpriteStrip(ch.id, kind === 'stomp' ? 'fx-pisao' : 'fx-chute')) continue;
      if (kind === 'scream') continue; // as ondas vêm dos efeitos
      if (kind === 'flash') {
        const fxc = b.x + b.w * 0.45;
        const fyc = -(b.y + b.h / 2);
        c.fillStyle = 'rgba(255,255,255,.92)';
        c.strokeStyle = OUT;
        c.lineWidth = 4;
        c.beginPath();
        for (let k = 0; k < 20; k++) {
          const a = (k * Math.PI) / 10 + f.sf;
          const rr = (k % 2 ? 0.42 : 1) * Math.max(b.w, b.h) * 0.62;
          c.lineTo(fxc + Math.cos(a) * rr, fyc + Math.sin(a) * rr * 0.8);
        }
        c.closePath();
        c.fill();
        c.stroke();
        continue;
      }
      if (kind === 'spray') {
        for (let k = 0; k < 16; k++) {
          const t = k / 16;
          c.fillStyle = `rgba(14,10,16,${0.85 - t * 0.45})`;
          c.beginPath();
          c.arc(b.x + t * b.w + Math.sin(k * 7 + f.sf) * 14, -(b.y + b.h / 2) + Math.cos(k * 5 + f.sf * 2) * b.h * 0.35 * t, 16 + t * 34, 0, Math.PI * 2);
          c.fill();
        }
        continue;
      }
      if (kind === 'stomp') {
        c.strokeStyle = '#fff6d0';
        c.lineWidth = 7;
        for (let k = -3; k <= 3; k++) {
          c.beginPath();
          c.moveTo(b.x + b.w * 0.5 + k * 34, -8);
          c.lineTo(b.x + b.w * 0.5 + k * 62, -70 - (3 - Math.abs(k)) * 22);
          c.stroke();
        }
        continue;
      }
      if (kind === 'laser') {
        const y = -(b.y + b.h / 2) - 60;
        for (const [w, colr] of [[b.h * 0.5, '#ff2a2a'], [b.h * 0.22, '#fff3f0']]) {
          c.strokeStyle = colr;
          c.lineWidth = w + Math.sin(f.sf * 1.7) * 8;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(J.head[0] + 30, J.head[1] - 4);
          c.lineTo(b.x + b.w, y);
          c.stroke();
        }
        continue;
      }
      if (kind === 'quake') {
        c.strokeStyle = '#2a1408';
        c.lineWidth = 9;
        for (const s of [-1, 1]) {
          c.beginPath();
          c.moveTo(0, 6);
          for (let k = 1; k < 14; k++) c.lineTo(s * k * 150, 6 + ((k * 37 + f.sf * 13) % 46) - 23);
          c.stroke();
        }
        continue;
      }
      if (kind === 'bite') {
        const cx0 = b.x + b.w * 0.6;
        const cy0 = -(b.y + b.h / 2);
        c.fillStyle = '#fff';
        c.strokeStyle = OUT;
        c.lineWidth = 4;
        for (const s of [-1, 1]) {
          c.beginPath();
          for (let k = 0; k <= 6; k++) c.lineTo(cx0 - 70 + k * 23, cy0 + s * (k % 2 ? 12 : 58));
          c.closePath();
          c.fill();
          c.stroke();
        }
        continue;
      }
      if (b.w > 900) continue;
      const cx = b.x + b.w * 0.55;
      const cy = -(b.y + b.h / 2);
      c.save();
      c.translate(cx, cy);
      c.globalAlpha = 0.85;
      c.beginPath();
      c.ellipse(0, 0, b.w * 0.55, Math.max(26, b.h * 0.42), 0, -Math.PI * 0.42, Math.PI * 0.42);
      c.ellipse(-b.w * 0.16, 0, b.w * 0.5, Math.max(16, b.h * 0.3), 0, Math.PI * 0.36, -Math.PI * 0.36, true);
      c.closePath();
      c.fillStyle = f.move.type === 'normal' ? '#fff8e0' : col.accent;
      c.fill();
      c.restore();
    }
  }
  c.restore();
}

/** Desenha as caixas de acerto (vermelho) e do corpo (verde) para depuração. */
export function drawBoxes(c, f) {
  const gy = SYS.GROUND_Y;
  const draw = (wb, col) => {
    c.fillStyle = col + '44';
    c.strokeStyle = col;
    c.lineWidth = 2;
    c.fillRect(wb.l, gy - wb.t, wb.r - wb.l, wb.t - wb.b);
    c.strokeRect(wb.l, gy - wb.t, wb.r - wb.l, wb.t - wb.b);
  };
  for(const region of hurtRegions(f)) draw(worldBox(f,region), '#35e06a');
  if (f.state === 'attack') {
    for (const h of f.move.hits) if (f.sf >= h.from && f.sf <= h.to) draw(worldBox(f,strikeBox(f,h)), '#ff3344');
  }
}

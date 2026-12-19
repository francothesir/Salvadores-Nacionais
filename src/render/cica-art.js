import { drawSpriteEffect } from './sprites.js';
import { SYS } from '../data/system.js';

const mint = '#40f9d7', gold = '#ffdb43';
const flowers = new Set(['5H', 'c2', '6H']);
const extinguisher = new Set(['5S', '2S']);

// All positions are local to the fighter. The renderer already mirrors them.
function gleam(c, x, y, size, color) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, r = i % 2 ? size * .23 : size;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
}

function wave(c, x, y, r, angle, color, width) {
  c.beginPath();
  c.arc(x, y, r, angle - .74, angle + .74);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

// Keep the moving microphone visible even on the first frame of a cold load.
export function drawCicaMic(c, age) {
  const p = age % 12 / 12;
  wave(c, -34, 0, 54 + p * 34, 0, mint, 5);
  wave(c, -34, 0, 43 + p * 34, 0, '#fffbc7', 3);
  gleam(c, -64 - p * 50, 12 * Math.cos(p * Math.PI * 2), 12 * (1 - p), gold);
  if (!drawSpriteEffect(c, 'cica-fx', 'microfone', p, 0, 0, 132, 132)) {
    c.fillStyle = '#202238';
    c.fillRect(-40, -8, 65, 16);
    c.beginPath();
    c.arc(27, 0, 18, 0, Math.PI * 2);
    c.fillStyle = '#e7f4ff';
    c.fill();
  }
}

// The beat strip contains the cylinder, two splashes and three fire jets.
export function drawCicaProjectile(c, kind, age) {
  const tank = kind === 'extintor';
  const cell = tank ? 0 : 1 + Math.floor(age / 3) % 2;
  wave(c, -84, 0, 78 + age % 5 * 5, 0, tank ? mint : gold, 4);
  c.save();
  if (tank) c.rotate(age * .29 - .6);
  const size = tank ? 198 : 210;
  if (!drawSpriteEffect(c, 'cica-fx', 'beat', cell / 6, tank ? 23 : -32, 0, size)) {
    c.fillStyle = tank ? '#ec3324' : '#ff8d14';
    if (tank) {
      c.fillRect(-23, -50, 46, 100);
      c.fillStyle = '#282030';
      c.fillRect(-24, 41, 48, 13);
      c.fillRect(-9, -64, 38, 14);
    } else {
      c.beginPath();
      c.arc(0, 0, 36, 0, Math.PI * 2);
      c.fill();
      gleam(c, -38, -8, 23, gold);
    }
  }
  c.restore();
}

function fire(c, hit, age, extended) {
  // Coordinates of the lighter in the two contact drawings.
  const x = extended ? 229 : 160, y = extended ? -372 : -402;
  const dx = hit.box.x + hit.box.w - x, dy = -250 - y;
  const length = Math.hypot(dx, dy);
  c.translate(x, y);
  c.rotate(Math.atan2(dy, dx));
  const cell = 3 + Math.floor(age / 2) % 3;
  if (!drawSpriteEffect(c, 'cica-fx', 'beat', cell / 6, length / 2, 0, length * 1.12, 506)) {
    for (let i = 0; i < 9; i++) {
      const t = i / 9;
      gleam(c, t * length, Math.sin(age + i) * t * 46, 25 + 100 * t, i % 2 ? gold : '#fb4015');
    }
  }
  for (let i = 0; i < 10; i++) {
    const t = (age / 16 + i * .31) % 1;
    gleam(c, length * t, Math.sin(i * 13) * t * 144 - 22 * t, 4 + 8 * t, gold);
  }
}

function spray(c, key, hit, phase) {
  const low = key === '2S';
  const y = low ? -107 : -317;
  const tip = low ? -60 : -265;
  const nozzle = low ? 220 : 201, span = hit.box.x + hit.box.w - nozzle;
  c.save();
  c.translate(nozzle, y);
  c.rotate(Math.atan2(tip - y, span));
  const length = Math.hypot(span, tip - y);
  c.fillStyle = '#deffffa8';
  c.beginPath();
  c.moveTo(0, -5);
  c.lineTo(length * .79, -36);
  c.lineTo(length, 0);
  c.lineTo(length * .79, 35);
  c.lineTo(0, 5);
  c.fill();
  drawSpriteEffect(c, 'cica-fx', 'fumaca', phase, length / 2, 0, length * 1.38, low ? 234 : 286);
  for (let i = 0; i < 11; i++) {
    const t = (phase + i * .37) % 1;
    gleam(c, t * length, Math.sin(i * 11) * t * (low ? 55 : 72), 4 + 7 * t, '#fff');
  }
  c.restore();
}

function swing(c, key, box, p, second) {
  const low = box.y <= 35 && box.h < 150;
  const rising = key === '4S' || key === '2H';
  const angle = rising ? -1.2 : key === '6M' || key === 'jH' ? .88 : second ? -.32 : 0;
  const x = box.x + box.w - 19, y = -(box.y + box.h * (rising ? .76 : .5));
  const radius = Math.min(110, box.h * .5 + 25);
  c.translate(x, y);
  c.rotate(angle);
  c.scale(1, low ? .48 : 1);
  const color = flowers.has(key) ? '#ff5268' : second || key === 'blindado' ? gold : mint;
  for (let i = 0; i < 2; i++) {
    wave(c, -radius, 0, radius * (.8 + p * .5 - i * .13), 0,
      i ? '#fffbd5' : color, (i ? 5 : 11) * (1 - p) + 1);
  }
  gleam(c, 12 * p, -radius * .57, 20 * (1 - p), gold);
  if (rising || key === 'c1' || key === 'blindado') {
    wave(c, -radius, 0, radius * (1 + p), 0, gold, 5 * (1 - p));
  }
}

export function drawCicaAttack(c, f) {
  if (f.state === 'techroll') {
    const p = f.sf / SYS.TECH_ROLL.frames;
    for (let i = 0; i < 5; i++) {
      const t = (p + i / 5) % 1;
      gleam(c, -f.rollDir * (82 + 170 * t), -8 - 36 * Math.sin(t * Math.PI),
        13 * (1 - t), i % 2 ? mint : gold);
    }
    return true;
  }
  if (f.state === 'win') {
    for (let i = 0; i < 7; i++) {
      const p = (f.sf / 60 + i / 7) % 1;
      gleam(c, Math.cos(i * 5) * 208, -335 - 235 * p, Math.sin(p * Math.PI) * 17, i % 2 ? gold : mint);
    }
    return true;
  }
  if (f.state !== 'attack') return false;
  const { move: m, moveKey: key, sf } = f;
  if (m.spawn.length) {
    for (const shot of m.spawn) {
      const p = (sf - shot.at) / 10;
      if (p < 0 || p >= 1) continue;
      c.save();
      c.globalAlpha *= 1 - p;
      wave(c, shot.x, -shot.y - shot.h / 2, 24 + p * 110, 0, gold, 9);
      c.restore();
    }
    if (!m.hits.length) return true;
  }
  // Use actual move data, including turbo startup and the gap in Boom Bap.
  const i = m.hits.findLastIndex(h => sf >= h.from);
  if (i < 0) return true;
  const hit = m.hits[i], age = sf - m.hits[0].from;
  const tail = hit.to + 6;
  if (sf >= tail) return true;
  const p = (sf - hit.from) / (tail - hit.from);
  c.save();
  c.globalAlpha *= Math.min(1, (tail - sf) / 6);
  if (key === 'SA3') {
    if (sf <= hit.to || i < m.hits.length - 1) fire(c, hit, age, i % 2);
  } else if (extinguisher.has(key)) {
    spray(c, key, hit, p);
  } else {
    if (flowers.has(key)) {
      const low = key === 'c2';
      drawSpriteEffect(c, 'cica-fx', 'petalas', p, 203 + 91 * p,
        low ? -66 - 72 * p : -316 + 118 * p, 195, 195);
    }
    swing(c, key, hit.box, p, i > 0);
  }
  c.restore();
  return true;
}

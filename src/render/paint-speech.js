import { SYS } from '../data/system.js';
import { cameraPoint } from './fight-camera.js';

// The second paint burst is the punchline. Follow the actual move clock so a
// freeze holds the line, and interruptions never leave a bubble on a new pose.
export function paintSpeech(f, camera) {
  if (f.ch.id !== 'franco' || f.state !== 'attack' || f.moveKey !== 'SA1'
      || !f.move?.hits?.[1] || f.sf < f.move.hits[1].from || f.sf >= f.move.total) return null;
  const head = cameraPoint(camera, f.x, SYS.GROUND_Y - f.y - 385);
  const clamp = x => Math.min(camera.viewportWidth - 112, Math.max(112, x));
  const x = clamp(head.x - f.face * 115);
  const y = Math.max(camera.safeTop + 55, head.y - 144);
  return { x, y, tip: Math.max(-110, Math.min(110, head.x - x)) };
}

export function drawPaintSpeech(c, fighter, camera) {
  const box = paintSpeech(fighter, camera);
  if (!box) return;
  const { x, y, tip } = box;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.lineJoin = 'round';
  c.lineWidth = 6;
  c.strokeStyle = '#170f19';
  c.fillStyle = '#ffbf1f';
  c.beginPath();
  c.ellipse(4, 6, 100, 46, 0, 0, 2 * Math.PI);
  c.fill();
  c.stroke();
  c.fillStyle = '#fff9e9';
  c.beginPath();
  c.moveTo(-100, 0);
  c.bezierCurveTo(-100, -63, 100, -63, 100, 0);
  c.quadraticCurveTo(100, 36, tip * .4 + 17, 44);
  c.quadraticCurveTo(tip * .7 + 10, 70, tip, 88);
  c.quadraticCurveTo(tip * .45 - 16, 73, tip * .4 - 17, 44);
  c.quadraticCurveTo(-100, 36, -100, 0);
  c.closePath();
  c.fill();
  c.stroke();
  c.font = 'italic 900 50px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#170f19';
  c.fillText('pintei', -2, -1, 155);
  c.restore();
}

import { getDrawnAuthoredAction, drawSpriteLayer } from './sprites.js';
import { MAJIS_ART_CROPS } from '../data/majis-art.js';

const heroes = new Set(['majis', 'chapuh', 'dney']);
const normals = new Set(['5L','5M','5H','2L','2M','2H','3H','6M','jL','jM','jH','blindado']);

/** Presentation only: the real hit window remains owned by the core. */
export function authoredStrikeFxState(f) {
  if (!heroes.has(f.ch.id) || f.state !== 'attack' || !normals.has(f.moveKey)) return null;
  const sample = getDrawnAuthoredAction(f, 'golpe-' + f.moveKey);
  if (!sample) return null;
  const hit = f.move.hits.find(h => f.sf >= h.from && f.sf <= h.to);
  // A delayed alternate palette may retain an earlier drawing. Do not attach
  // contact feedback to a preparation/recovery drawing that happened to survive.
  const expected = sample.item.timeline?.sfToDrawing?.[f.sf];
  return { character: f.ch.id, active: !!hit && sample.index === expected,
    box: hit?.box, progress: hit ? (f.sf - hit.from) / Math.max(1, hit.to - hit.from + 1) : 0 };
}

/** Suppress the legacy recovery arc only when approved authored art was drawn. */
export function drawAuthoredStrikeFx(c, f) {
  const state = authoredStrikeFxState(f);
  if (!state) return false;
  if (!state.active) return true;
  // Keep each normal's existing material/weapon effect inside its real active
  // window. The false return continues the established character FX chain.
  if (f.moveKey !== '5L') return false;
  const b = state.box, edge = b.x + b.w, y = -(b.y + b.h / 2);
  if (state.character === 'majis') {
    const w = Math.min(88, b.w);
    if (drawSpriteLayer(c, 'majis-fx', 'fx-power-chord', Math.min(3, Math.floor(state.progress * 4)),
      { x: edge - w / 2, y, w, h: b.h, crop: MAJIS_ART_CROPS['fx-power-chord'] })) return true;
  }
  // Existing ink palette, with the stroke trailing the striking hand/weapon.
  // Its visible extent stays inside the actual attack box in facing space.
  const w = Math.min(54, b.w), h = Math.min(22, b.h / 3);
  c.save();
  c.strokeStyle = state.character === 'majis' ? '#9df0ff' : '#fff8e0';
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(edge - w, y - h);
  c.quadraticCurveTo(edge - 5, y - h / 2, edge - 3, y);
  c.quadraticCurveTo(edge - 5, y + h / 2, edge - w, y + h);
  c.stroke();
  c.restore();
  return true;
}

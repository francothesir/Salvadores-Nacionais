import { SYS } from '../data/system.js';
import { HERO_ART_ACTIONS } from '../data/hero-art-actions.js';
import { HERO_CONTACT } from '../data/hero-contact.js';
import { hurtbox, overlap, worldBox } from './fighter.js';

const { stand, crouch, air, down } = SYS.BODY;
const box = (x,y,w,h) => ({x,y,w,h});
const regions = new Map([
  [stand, [
    box(-52,360,104,120), // head
    box(-68,137,136,244), // torso and hips
    box(-86,192,172,154), // arms
    box(-77,0,70,158), box(7,0,70,158), // legs and shoes
  ]],
  [crouch, [
    box(-53,193,103,107),
    box(-69,58,138,160),
    box(-80,101,167,106),
    box(-82,0,78,114), box(4,0,78,114),
  ]],
  [air, [
    box(-53,333,106,117),
    box(-69,153,138,202),
    box(-83,229,166,111),
    box(-78,70,72,117), box(6,70,72,117),
  ]],
  [down, [down]],
]);

export function strikeBox(f, hit) {
  if (hit.guard === 'throw' || f.move?.isTurbo) return hit.box;
  // One timed gameplay envelope for both facings, preserving independent artwork.
  const direction = 'right';
  const samples = HERO_CONTACT[f.ch.id]?.[f.moveKey]?.[direction];
  if (!samples) return hit.box;
  const timeline = HERO_ART_ACTIONS[f.ch.id]?.['golpe-' + f.moveKey]?.[direction]?.timeline;
  const drawing = timeline?.sfToDrawing[f.sf];
  const sample = samples.find(([index])=>index===drawing);
  if (!sample) return hit.box;
  const [,reach,bottom,top] = sample;
  return box(hit.box.x,bottom,reach-hit.box.x,top-bottom);
}

export function hurtRegions(f) {
  const posture = hurtbox(f);
  const body = regions.get(posture);
  if (f.state !== 'attack' || !HERO_CONTACT[f.ch.id]?.[f.moveKey]) return body;
  // Put the extended shoe and bare striking hand on the receiving side as
  // well. A guitar, spray can, and painted trail are not vulnerable limbs.
  if (f.moveKey !== '2L' && !(f.moveKey === '5L' && f.ch.id === 'dney')) return body;
  const active = f.move.hits.find(h => f.sf >= h.from && f.sf <= h.to);
  if (!active) return body;
  const limb = strikeBox(f,active);
  return [...body,box(58,limb.y,Math.max(0,limb.x+limb.w-62),limb.h)];
}

export function bodyContact(attack, defender) {
  let best = null;
  let area = 0;
  for (const region of hurtRegions(defender)) {
    const target = worldBox(defender,region);
    if (!overlap(attack,target)) continue;
    const left = Math.max(attack.l,target.l), right = Math.min(attack.r,target.r);
    const bottom = Math.max(attack.b,target.b), top = Math.min(attack.t,target.t);
    const weight = (right-left)*(top-bottom);
    if (weight > area) {
      area = weight;
      best = {x:(left+right)/2,y:(bottom+top)/2};
    }
  }
  return best;
}

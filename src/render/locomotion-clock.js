import { SYS } from '../data/system.js';
const clocks = new WeakMap();
const mobile = new Set(['walk', 'run', 'dash', 'rush', 'backdash', 'runstop']);

/** A visual stride clock measured by actual travel; slow and a wall slow the feet too. */
export function locomotionClock(f) {
  if (!mobile.has(f.state)) return null;
  const owner = f.spriteSource || f, source = f.spriteSource || f;
  // Pose guides may omit a simulated position/character. Keep their explicit frame clock.
  if (!f.ch || !Number.isFinite(source.x) || !Number.isFinite(f.sf)) return null;
  const position = source.x;
  let prev = clocks.get(owner);
  const reverse = f.vx * f.face < 0;
  const key = `${f.state}/${f.face}/${reverse}`;
  const baseSpeed = f.state === 'walk' ? (reverse ? f.ch.walkB : f.ch.walkF)
    : f.state === 'backdash' ? SYS.BACKDASH.speed
    : f.state === 'rush' ? SYS.RUSH.speed
    : f.state === 'dash' ? SYS.DASH.speed : SYS.DASH.runSpeed;
  if (!prev || prev.key !== key || f.sf < prev.sf) {
    prev = { key, sf: f.sf, x: position, clock: 0 };
  } else if (f.sf !== prev.sf) {
    const dt = Math.max(1, f.sf - prev.sf);
    const travel = Math.min(Math.abs(position - prev.x), Math.max(1, baseSpeed) * dt * 2);
    prev.clock += travel / Math.max(1, baseSpeed);
    prev.x = position; prev.sf = f.sf;
  }
  clocks.set(owner, prev);
  return prev.clock;
}

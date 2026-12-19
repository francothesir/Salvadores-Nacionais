import { SYS } from '../data/system.js';
const clocks = new WeakMap();
const running = new Set(['run', 'dash', 'rush', 'runstop']);

/** Keep the foot phase across dash → run → braking and short double taps.
 * Only actual travel advances a stride. Repainting a frozen tick is free. */
export function locomotionClock(f, frame) {
  const owner = f.spriteSource || f;
  const run = running.has(f.state);
  if (!run && f.state !== 'walk' && f.state !== 'backdash') {
    if (f.state !== 'idle' || f.sf > SYS.DASH.tapWindow) clocks.delete(owner);
    return null;
  }
  const x = owner.x;
  if (!f.ch || !Number.isFinite(x) || !Number.isFinite(f.sf)) return null;
  const reverse = f.vx * f.face < 0;
  const key = run ? 'run' : f.state === 'backdash' ? 'backdash' : reverse ? 'back' : 'forward';
  const speed = run ? SYS.DASH.runSpeed : f.state === 'backdash' ? SYS.BACKDASH.speed
    : reverse ? f.ch.walkB : f.ch.walkF;
  let clips = clocks.get(owner);
  if (!clips || clips.face !== f.face) {
    clips = { face: f.face };
    clocks.set(owner, clips);
  }
  const prev = clips[key];
  const changed = prev && f.state !== prev.state;
  const gap = frame - prev?.frame;
  const resume = run && gap >= 0 && gap <= SYS.DASH.tapWindow;
  const contiguous = prev && clips.last === key && (changed || f.sf >= prev.sf);
  if (!contiguous) {
    clips[key] = { clock: resume ? prev.clock : 0 };
  } else if (changed || f.sf !== prev.sf) {
    const dt = changed ? 1 + f.sf : f.sf - prev.sf;
    const distance = Math.abs(x - prev.x);
    // Ignore teleports (training reset, new round) instead of spinning in place.
    prev.clock += Math.min(distance / Math.max(1, speed), 2 * dt);
  }
  clips.last = key;
  Object.assign(clips[key], { x, frame, state: f.state, sf: f.sf });
  return clips[key].clock;
}

const passiveSteps = new WeakMap();

/** Body separation moves an idle training partner even with no directional
 * input. Show the corresponding footwork without giving the dummy velocity,
 * walk cancels or a different hurtbox in the simulation. */
export function pushedWalkView(f) {
  const owner = f.spriteSource || f;
  if (f.state !== 'idle' || f.y > 0 || f.ghost || !Number.isFinite(f.sf)) {
    passiveSteps.delete(owner);
    return f;
  }
  const prev = passiveSteps.get(owner);
  if (prev?.sf === f.sf) return prev.vx ? { ...f, state:'walk', vx:prev.vx, spriteSource:owner } : f;
  const dt = f.sf - prev?.sf;
  const dx = f.x - prev?.x;
  // Ignore initial placement, teleports and subpixel settling at a wall.
  const vx = dt > 0 && dt <= 8 && Math.abs(dx) >= .5 && Math.abs(dx) <= 20 * dt ? dx / dt : 0;
  passiveSteps.set(owner, { sf:f.sf, x:f.x, vx });
  return vx ? { ...f, state:'walk', vx, spriteSource:owner } : f;
}

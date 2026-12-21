import { SYS } from '../data/system.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const follow = (from, to, rate, seconds) => to + (from - to) * Math.exp(-rate * seconds);

// Visible jump, air guard and aerial strike bounds measured from the
// foot anchor. Both packs fit under 480 including Franco's left-facing art.
function jumpHeight(f) {
  if (f.ch?.id === 'cica' || f.ch?.id === 'franco') return 480;
  return f.ch?.id === 'djabo' ? 660 : 580;
}

// The simulation applies gravity before displacement on every airborne tick.
function jumpEnvelope(f) {
  const v = SYS.JUMP.vy * (f.ch?.jumpScale || 1);
  const ticks = Math.floor(v / SYS.GRAVITY);
  // Takeoff starts at y = 1. Round up to keep fractional gravity inside the frame.
  // Keep a uniform minimum headroom (905) so low-jump bosses like Pai do Fujão
  // and Laranjão do not open over-zoomed and shrink abruptly on aerial launches.
  return Math.max(905, jumpHeight(f) + Math.ceil(1 + ticks * v - SYS.GRAVITY * ticks * (ticks + 1) / 2));
}

/** Presentation bounds include hair, props and raised limbs, independently of hurtboxes. */
export function fighterCameraBounds(f) {
  const down = ['knockdown', 'ko'].includes(f.state) && f.y <= 0;
  const radius = down ? 260 : f.state === 'attack' ? 250 : 190;
  // Both authored Djabo forms raise the trident above the generic 580px silhouette.
  const airHit = f.state === 'air_hit';
  const airborne = f.y > 0 || f.state === 'air' || airHit || (f.state === 'attack' && f.move?.air);
  const height = down ? 200 : airHit ? (f.ch?.id === 'djabo' ? 560 : 430) : airborne ? jumpHeight(f) : f.ch?.id === 'djabo' ? 660 : 580;
  return { left: f.x - radius, right: f.x + radius,
    top: SYS.GROUND_Y - f.y - height, bottom: SYS.GROUND_Y + 20 };
}

/** Exponential time-based following; never modifies a fighter or the simulation. */
export function fightCameraView(fighters, previous, deltaMs = 1000 / 60, options = {}) {
  const seconds = clamp(Number.isFinite(deltaMs) ? deltaMs / 1000 : 1 / 60, 0, .1);
  const viewportWidth = Number.isFinite(options.viewportWidth) && options.viewportWidth > 0 ? options.viewportWidth : SYS.VIEW_W;
  const safeTop = options.portrait || options.externalHud ? 24 : options.compactHud ? 320 : 174;
  const bounds = fighters.map(fighterCameraBounds);
  const left = Math.min(...bounds.map(b => b.left)) - 24;
  const right = Math.max(...bounds.map(b => b.right)) + 24;
  const top = Math.min(...bounds.map(b => b.top));
  // Reserve one ordinary jump from the opening frame. Only higher
  // launches, double jumps or horizontal separation require a wider lens.
  const height = Math.max(SYS.GROUND_Y - top, ...fighters.map(jumpEnvelope));
  const vertical = (SYS.GROUND_Y - safeTop) / height;
  // Reserve the reach of a normal attack on both sides. A boss reacting
  // to takeoff used to change the lens even when neither root moved.
  const separation = Math.max(...fighters.map(f => f.x)) - Math.min(...fighters.map(f => f.x));
  const horizontal = viewportWidth / Math.max(right - left, separation + 2 * (250 + 24));
  // A narrow separate touch display needs immediate horizontal safety too.
  // The legacy 16:9 projection keeps its original zoom/follow contract.
  const minZoom = options.externalHud ? Math.min(.4, horizontal, vertical) : .4;
  const ceiling = options.externalHud ? Math.min(vertical, horizontal) : vertical;
  const targetZoom = clamp(Math.min(horizontal, vertical), minZoom, 1);
  const oldZoom = previous?.zoom ?? targetZoom;
  // Immediate safety ceiling prevents clipping even after a launch/teleport;
  // normal zoom transitions remain smooth and return more slowly.
  const zoom = clamp(Math.min(ceiling, follow(oldZoom, targetZoom,
    targetZoom < oldZoom ? 10 : 4, seconds)), minZoom, 1);
  const width = viewportWidth / zoom;
  const lo = -160, hi = SYS.STAGE_W + 160 - width;
  const targetX = hi < lo ? (SYS.STAGE_W - width) / 2
    : clamp((left + right) / 2 - width / 2, lo, hi);
  let x = hi < lo ? targetX : clamp(follow(previous?.x ?? targetX, targetX, 10.46, seconds), lo, hi);
  if (right - width <= left && hi >= lo) x = clamp(clamp(x, right - width, left), lo, hi);
  const offsetY = SYS.GROUND_Y * (1 - zoom);
  return { x, zoom, width, viewportWidth, safeTop, offsetY, top: -offsetY / zoom,
    bottom: (SYS.VIEW_H - offsetY) / zoom };
}

export const cameraPoint = (view, x, y) => ({ x: (x - view.x) * view.zoom, y: y * view.zoom + view.offsetY });

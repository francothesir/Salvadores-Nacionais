import { SYS } from '../data/system.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const follow = (from, to, rate, seconds) => to + (from - to) * Math.exp(-rate * seconds);

/** Presentation bounds include hair, props and raised limbs, independently of hurtboxes. */
export function fighterCameraBounds(f) {
  const down = ['knockdown', 'ko'].includes(f.state) && f.y <= 0;
  const radius = down ? 260 : f.state === 'attack' ? 250 : 190;
  // Both authored Djabo forms raise the trident above the generic 580px silhouette.
  const height = down ? 200 : f.ch?.id === 'djabo' ? 660 : 580;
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
  // Look ahead on ascent so zoom begins before the head reaches the HUD.
  const anticipate = Math.max(...fighters.map(f => Math.max(0, f.vy || 0) * 4));
  const vertical = (SYS.GROUND_Y - safeTop) / Math.max(1, SYS.GROUND_Y - top);
  const horizontal = viewportWidth / (right - left);
  // A narrow separate touch display needs immediate horizontal safety too.
  // The legacy 16:9 projection keeps its original zoom/follow contract.
  const minZoom = options.externalHud ? Math.min(.4, horizontal, vertical) : .4;
  const ceiling = options.externalHud ? Math.min(vertical, horizontal) : vertical;
  const targetZoom = clamp(Math.min(1, horizontal,
    (SYS.GROUND_Y - safeTop) / Math.max(1, SYS.GROUND_Y - top + anticipate)), minZoom, 1);
  const oldZoom = previous?.zoom ?? 1;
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

import { SYS } from '../data/system.js';

const LIGHTS = {
  rio: { rim: 'rgba(255,244,216,.35)', brightness: 1.015 },
  inferno: { rim: 'rgba(255,180,116,.7)', brightness: 1.08 },
  mansao: { rim: 'rgba(255,222,164,.48)', brightness: 1.025 },
  palco: { rim: 'rgba(170,195,255,.5)', brightness: 1.035 },
  banheiros: { rim: 'rgba(188,189,255,.4)', brightness: 1.025 },
  aeroporto: { rim: 'rgba(255,199,165,.4)', brightness: 1.02 },
  washington: { rim: 'rgba(255,242,203,.35)', brightness: 1.015 },
  belem: { rim: 'rgba(252,216,166,.35)', brightness: 1.015 },
};
export const arenaLighting = id => {
  const light = LIGHTS[id] || LIGHTS.belem;
  // A per-draw drop-shadow forces dense sprite atlases through an expensive
  // filtered surface in Chromium. Keep the arena exposure; ground shadows,
  // authored shading and the alternate-player halo are rendered separately.
  return { ...light, filter: `brightness(${light.brightness})` };
};

export function fighterShadow(f, presentation) {
  if (f.ghost) return null;
  const altitude = Math.max(0, presentation?.y ?? f.y);
  const height = Math.min(1, altitude / 600);
  const down = ['knockdown', 'ko'].includes(f.state) && altitude === 0;
  return { x: presentation?.x ?? f.x, y: SYS.GROUND_Y + 6,
    rx: down ? 178 : 104 - height * 25,
    ry: down ? 16 : 15 + height * 5, alpha: .36 * (1 - height * .76), softness: .46 + height * .36 };
}

export function drawFighterShadow(c, f, presentation) {
  const s = fighterShadow(f, presentation); if (!s) return;
  c.save(); c.translate(s.x, s.y); c.scale(s.rx, s.ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(10,5,15,${s.alpha})`);
  g.addColorStop(s.softness, `rgba(10,5,15,${s.alpha * .65})`);
  g.addColorStop(1, 'rgba(10,5,15,0)'); c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.restore();
}

/** Small body-only squash keeps feet planted and preserves all recovery times. */
export function bodyCompression(f) {
  if (f.state === 'prejump') {
    const q = Math.min(1, (f.sf || 0) / SYS.JUMP.pre);
    return { x: 1 + q * .018, y: 1 - q * .035 };
  }
  if (f.state === 'land') {
    const q = Math.min(1, (f.sf || 0) / Math.max(1, f.landFrames || SYS.JUMP.land));
    return { x: 1 + .025 * (1 - q), y: 1 - .045 * (1 - q) };
  }
  return { x: 1, y: 1 };
}

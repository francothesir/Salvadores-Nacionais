/** Scenery overscan only: reflected edge painting extends sky/floor beyond the
 * finite walkable arena during aerial zoom. Never duplicates interactive props. */
export function stageViewport(options = {}) {
  const v = options.viewport || options;
  return { width: Math.max(1920, Math.min(5120, v.width || 1920)), top: Math.min(0, v.top || 0),
    bottom: Math.min(1536, Math.max(1080, v.bottom || 1080)) };
}

function devicePad(c, horizontal) {
  const m = c.getTransform?.();
  const scale = m ? horizontal ? Math.hypot(m.a, m.b) : Math.hypot(m.c, m.d) : 1;
  return scale > 0 && Number.isFinite(scale) ? 2 / scale : 2;
}

export function drawHorizontalBleed(c, image, x, y, width, height, viewportWidth, source = null) {
  const pad = devicePad(c, true);
  const draw = at => source ? c.drawImage(image, ...source, at, y, width, height)
    : c.drawImage(image, at, y, width, height);
  const seam = (edge, right) => {
    if (!(image.width > 0 && image.height > 0)) return;
    const [sx, sy, sw, sh] = source || [0, 0, image.width, image.height];
    c.drawImage(image, right ? sx + sw - 1 : sx, sy, 1, sh, edge - pad, y, pad * 2, height);
  };
  draw(x);
  for (let edge = x, n = 1; edge > 0; edge -= width, n++) {
    const at = edge - width;
    seam(edge, n % 2 === 0);
    c.save();
    if (n % 2) { c.translate(at + width, 0); c.scale(-1, 1); draw(0); }
    else draw(at);
    c.restore();
  }
  const end = x + width;
  for (let at = end, n = 1; at < viewportWidth; at += width, n++) {
    seam(at, n % 2 === 1);
    c.save();
    if (n % 2) { c.translate(at + width, 0); c.scale(-1, 1); draw(0); }
    else draw(at);
    c.restore();
  }
}

export function drawSkyOverscan(c, image, x, width, height, view) {
  if (view.top >= 0) return;
  // Fractional zoom can antialias both edges against transparent pixels. Paint
  // the sky across their shared boundary before clipping its reflected half.
  const pad = devicePad(c, false);
  c.save(); c.beginPath(); c.rect(0, -pad, view.width, pad * 2); c.clip();
  // Repeat the exact edge row. A four-world-unit band can cover less than one
  // device pixel on a small zoomed canvas, leaving a dark antialiased join.
  drawHorizontalBleed(c, image, x, -pad, width, pad * 2, view.width,
    [0, 0, image.width, 1]); c.restore();
  c.save(); c.beginPath(); c.rect(0, view.top, view.width, -view.top); c.clip();
  c.scale(1, Math.min(-1, view.top / height));
  drawHorizontalBleed(c, image, x, 0, width, height, view.width); c.restore();
}

export function drawFloorOverscan(c, image, x, y, width, height, view) {
  drawHorizontalBleed(c, image, x, y, width, height, view.width);
  const end = y + height;
  if (view.bottom <= end) return;
  c.save(); c.beginPath(); c.rect(0, end, view.width, view.bottom - end); c.clip();
  // Aerial/mobile cameras may reveal more than one floor-height below the arena.
  for (let at = end, n = 1; at < view.bottom; at += height, n++) {
    c.save();
    if (n % 2) {
      c.translate(0, at + height); c.scale(1, -1);
      drawHorizontalBleed(c, image, x, 0, width, height, view.width);
    } else drawHorizontalBleed(c, image, x, at, width, height, view.width);
    c.restore();
  }
  c.restore();
}

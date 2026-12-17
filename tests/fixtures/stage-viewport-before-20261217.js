// Frozen negative control: stage-viewport.js from published edc2af526ae1996c2dc9f240b9356e64974f959e.
// Keep the former seam-producing rasterizer independent of production fixes.
/** Scenery overscan only: reflected edge painting extends sky/floor beyond the
 * finite walkable arena during aerial zoom. Never duplicates interactive props. */
export function stageViewport(options = {}) {
  const v = options.viewport || options;
  return { width: Math.max(1920, Math.min(5120, v.width || 1920)), top: Math.min(0, v.top || 0),
    bottom: Math.min(1536, Math.max(1080, v.bottom || 1080)) };
}

export function drawHorizontalBleed(c, image, x, y, width, height, viewportWidth) {
  c.drawImage(image, x, y, width, height);
  for (let edge = x, n = 1; edge > 0; edge -= width, n++) {
    const at = edge - width;
    c.save();
    if (n % 2) { c.translate(at + width, 0); c.scale(-1, 1); c.drawImage(image, 0, y, width, height); }
    else c.drawImage(image, at, y, width, height);
    c.restore();
  }
  const end = x + width;
  for (let at = end, n = 1; at < viewportWidth; at += width, n++) {
    c.save();
    if (n % 2) { c.translate(at + width, 0); c.scale(-1, 1); c.drawImage(image, 0, y, width, height); }
    else c.drawImage(image, at, y, width, height);
    c.restore();
  }
}

export function drawSkyOverscan(c, image, x, width, height, view) {
  if (view.top >= 0) return;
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

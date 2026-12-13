/** Opaque Belém sky only. The original painting is never resized or edited.
 * Reflected draws meet at fractional device pixels during aerial zoom. Paint
 * the exact edge texels underneath those joins before drawing the originals,
 * so two antialiased edges cannot reveal the dark frame clear colour. */
export function drawBelemSkyOverscan(c, image, width, height, view) {
  if (view.top >= 0) return;
  const m = c.getTransform?.();
  const scale = m ? Math.min(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) : 1;
  const pad = 2 / Math.max(.05, scale);
  const copies = Math.ceil(view.width / width);
  const vertical = Math.min(-1, view.top / height);
  const tile = (n, draw) => {
    c.save(); c.translate(n * width, 0);
    if (n % 2) { c.translate(width, 0); c.scale(-1, 1); }
    draw(); c.restore();
  };
  c.save(); c.beginPath();
  // Extend beneath world y=0: the cached background's fractional top edge
  // must blend over sky rather than over the frame's dark clear colour.
  c.rect(0, view.top, view.width, -view.top + pad); c.clip();
  for (let n = 0; n < copies; n++) tile(n, () =>
    c.drawImage(image, 0, 0, image.width, 1, 0, -pad, width, pad * 2));
  for (let n = 1; n < copies; n++) {
    const sx = n % 2 ? image.width - 1 : 0, edge = n * width;
    c.save(); c.scale(1, vertical);
    c.drawImage(image, sx, 0, 1, image.height, edge - pad, 0, pad * 2, height);
    c.restore();
    // Cover the intersection of horizontal and vertical joins as well.
    c.drawImage(image, sx, 0, 1, 1, edge - pad, -pad, pad * 2, pad * 2);
  }
  c.save(); c.beginPath(); c.rect(0, view.top, view.width, -view.top); c.clip();
  c.scale(1, vertical);
  // Keep the original draw matrices/order outside the joins, including normal
  // third tiles: translating the context instead of the image can change a
  // sampled colour by one byte after fractional scaling in Canvas.
  c.drawImage(image, 0, 0, width, height);
  for (let n = 1; n < copies; n++) {
    const at = n * width;
    c.save();
    if (n % 2) { c.translate(at + width, 0); c.scale(-1, 1); c.drawImage(image, 0, 0, width, height); }
    else c.drawImage(image, at, 0, width, height);
    c.restore();
  }
  c.restore(); c.restore();
}

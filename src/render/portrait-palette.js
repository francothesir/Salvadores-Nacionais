// Ryuchi's two UI sources share the same head and neck at different scales.
// Grade only warm skin inside that silhouette, before the retro palette pass.
function skinRadius(y) {
  if (y < .28 || y > 1.02) return 0;
  return y < .72 ? .29 : .22 - (y - .72) * .48;
}

// The six-level palette flattens the warm midtone to tan. Restore that
// swatch only on the face and neck, never on the gold jacket embroidery.
export function ryuchiMidtone(data, i, width) {
  if (data[i] !== 204 || data[i + 1] !== 153 || data[i + 2] !== 102) return;
  const x = (i / 4) % width;
  const y = Math.floor(i / (4 * width));
  if (Math.abs(x / width - .5) >= skinRadius(y / width)) return;
  data[i] = 225; data[i + 1] = 139; data[i + 2] = 82;
}

export function shadeRyuchi(pixels, width, height) {
  for (let y = Math.floor(.28 * width); y < Math.min(height, 1.02 * width); y++) {
    const radius = skinRadius(y / width);
    for (let x = Math.ceil((.5 - radius) * width); x < (.5 + radius) * width; x++) {
      const i = 4 * (y * width + x);
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (r < 85 || r - g < 20 || g - b < 12 || r - g > (g - b) * 2.6) continue;
      pixels[i] = r * .92;
      pixels[i + 1] = g * .85;
      pixels[i + 2] = b * .77;
    }
  }
}

// Cache once with the other menu assets. The fighter renderer never uses this palette.
export function portraitPalette(id, image) {
  if (id !== 'portrait-ryuchi' && id !== 'icon-ryuchi') return image;
  const { width, height } = image;
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  let data;
  try { data = g.getImageData(0, 0, width, height); }
  catch { return image; } // File previews may not allow pixel reads.
  shadeRyuchi(data.data, width, height);
  g.putImageData(data, 0, 0);
  return canvas;
}

// Current arena artwork only: small embedded previews are decoded before menus open.
import {loadAssetImage} from './asset-loading.js';
const posters = new Map();
export async function loadStagePosters(all = {}) {
  posters.clear();
  await Promise.all(Object.entries(all).map(async ([id, url]) => {
    const item = { image: null, failed: false };
    posters.set(id, item);
    try {
      const image = await loadAssetImage(url,{priority:'essential'});
      if (!(image.width > 0 && image.height > 0)) throw Error('empty arena preview');
      item.image = image;
    } catch { item.failed = true; }
  }));
}
export function stagePosterStatus(id) {
  const item = posters.get(id);
  return { ready: !!item?.image, failed: !!item?.failed };
}
export function drawStagePoster(c, id, x, y, w, h) {
  const image = posters.get(id)?.image;
  if (!image) return false;
  c.drawImage(image, x, y, w, h);
  return true;
}
// An unavailable image must never resurrect an obsolete or unrelated arena.
export function drawStageBackdrop(c, id, x = 0, y = 0, w = 1920, h = 1080) {
  if (drawStagePoster(c, id, x, y, w, h)) return true;
  c.fillStyle = '#080b51'; c.fillRect(x, y, w, h);
  return false;
}

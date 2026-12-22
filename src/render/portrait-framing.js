import { PORTRAIT_FRAMING, PORTRAIT_TARGETS } from '../data/portrait-framing.js';

/** Choose the authored second-form portrait, without changing the fighter identity. */
export const portraitId = character => typeof character === 'string' ? character
  : character?.id === 'djabo' && character.form === 2 ? 'djabo-demonio' : character?.id;
export const portraitSourceAsset = assetId => PORTRAIT_FRAMING[assetId]?.source || assetId;

/** Uniform cover anchored at the top: square avatars keep the head, not the waist. */
export function coverGeometry(sourceWidth, sourceHeight, width, height) {
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  return { x: (width - sourceWidth * scale) / 2, y: 0, width: sourceWidth * scale, height: sourceHeight * scale, scale };
}

/** Facial landmarks, rather than whole-body alpha bounds, determine apparent scale. */
export function portraitGeometry(sourceWidth, sourceHeight, width, height, landmarks, kind = 'portrait') {
  if (landmarks?.bust) {
    // Keep the crown and sides inside the frame. A short frame crops only the torso.
    const scale = (1 - landmarks.margin) * width / sourceWidth;
    const w = sourceWidth * scale, h = sourceHeight * scale;
    return { x: Math.max(0, width / 2 - landmarks.center * w),
      y: Math.max(height * landmarks.margin, height - h), width: w, height: h, scale };
  }
  const target = PORTRAIT_TARGETS[kind];
  if (!target || !landmarks || ![landmarks.faceX, landmarks.eye, landmarks.chin].every(Number.isFinite)
    || landmarks.chin <= landmarks.eye) return coverGeometry(sourceWidth, sourceHeight, width, height);
  const frameWidth = kind === 'icon' ? 256 : 768, frameHeight = kind === 'icon' ? 256 : 1024;
  const outer = coverGeometry(frameWidth, frameHeight, width, height);
  let scale = (target.chin - target.eye) * frameHeight / ((landmarks.chin - landmarks.eye) * sourceHeight) * outer.scale;
  // Preserve a small top margin for tall hair, crowns and horns. Eye alignment
  // takes priority over an exact chin line when both cannot fit the source.
  if (Number.isFinite(landmarks.top) && landmarks.eye > landmarks.top) {
    scale = Math.min(scale, (target.eye - .02) * outer.height / ((landmarks.eye - landmarks.top) * sourceHeight));
  }
  return { x: outer.x + outer.width * .5 - landmarks.faceX * sourceWidth * scale,
    y: outer.y + outer.height * target.eye - landmarks.eye * sourceHeight * scale,
    width: sourceWidth * scale, height: sourceHeight * scale, scale };
}

export function drawCoverImage(c, image, x, y, width, height, flip = false) {
  const box = coverGeometry(image.width, image.height, width, height);
  c.save(); c.beginPath(); c.rect(x, y, width, height); c.clip();
  if (flip) { c.translate(x * 2 + width, 0); c.scale(-1, 1); }
  c.drawImage(image, x + box.x, y + box.y, box.width, box.height); c.restore();
}

export function drawFramedImage(c, image, assetId, x, y, width, height, flip = false, kind = assetId.startsWith('icon-') ? 'icon' : 'portrait') {
  const box = portraitGeometry(image.width, image.height, width, height, PORTRAIT_FRAMING[assetId], kind);
  c.save(); c.beginPath(); c.rect(x, y, width, height); c.clip();
  if (flip) { c.translate(x * 2 + width, 0); c.scale(-1, 1); }
  c.drawImage(image, x + box.x, y + box.y, box.width, box.height); c.restore();
}

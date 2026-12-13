const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const rect = (x, y, width, height) => ({ x, y, width, height });

/** CSS pixels, independent of backing resolution, animation and game simulation.
 * The arena is a separate center display: no controller may overlap its pixels.
 * Both thumb rails keep their own widths when the player swaps hands.
 */
export function landscapeTouchLayout(width, height, options = {}) {
  const inset = options.insets || {};
  const left = Math.max(0, Number(inset.left) || 0), right = Math.max(0, Number(inset.right) || 0);
  const top = Math.max(0, Number(inset.top) || 0), bottom = Math.max(0, Number(inset.bottom) || 0);
  const usableHeight = height - top - bottom;
  const buttonSize = clamp(usableHeight * (options.largeButtons ? .15 : .13), options.largeButtons ? 48 : 44, options.largeButtons ? 72 : 64);
  const gap = 6, rim = 10, gutter = 8;
  const padSize = clamp(usableHeight - 224, 96, 120);
  const gridWidth = buttonSize * 3 + gap * 2, gridHeight = buttonSize * 2 + gap * 2 + 44;
  const padRailWidth = padSize + rim * 2, buttonRailWidth = gridWidth + rim * 2;
  const leftWidth = options.leftHanded ? buttonRailWidth : padRailWidth;
  const rightWidth = options.leftHanded ? padRailWidth : buttonRailWidth;
  const padX = options.leftHanded ? width - right - padRailWidth : left;
  const buttonX = options.leftHanded ? left : width - right - buttonRailWidth;
  const arenaX = left + leftWidth + gutter, arenaWidth = width - right - rightWidth - gutter - arenaX;
  const hud = rect(arenaX, top + 4, arenaWidth, 96);
  const arena = rect(arenaX, top + 104, arenaWidth, usableHeight - 112);
  const controls = {
    dpad: rect(padX + rim, height - bottom - 8 - padSize, padSize, padSize),
    buttons: rect(buttonX + rim, height - bottom - 8 - gridHeight, gridWidth, gridHeight),
    pause: rect(buttonX + (buttonRailWidth - 48) / 2, top + 8, 48, 44),
    training: rect(padX + (padRailWidth - 88) / 2, top + 8, 88, 44),
    question: rect(buttonX + rim, top + 60, gridWidth, 44),
    lesson: rect(padX + 4, top + 60, padRailWidth - 8, Math.max(44, usableHeight - padSize - 76)),
    trainingPopup: rect(padX + 4, top + 58, padRailWidth - 8, 98),
  };
  return { arena, hud, controls, buttonSize, gap,
    rails: [rect(left, top, leftWidth, usableHeight), rect(width - right - rightWidth, top, rightWidth, usableHeight)],
    logicalWidth: arena.width / arena.height * 1080 };
}

/** env() is resolved by CSS, so Safari notches need no user-agent inference. */
export function touchSafeInsets(element = document.documentElement) {
  const css = getComputedStyle(element);
  return Object.fromEntries(['left', 'right', 'top', 'bottom'].map(side => [side, parseFloat(css.getPropertyValue(`--touch-safe-${side}`)) || 0]));
}

export function applyLandscapeTouchLayout(element, layout) {
  if (!layout) return;
  const setRect = (name, value) => {
    for (const [axis, n] of Object.entries(value)) element.style.setProperty(`--landscape-${name}-${axis}`, `${n}px`);
  };
  setRect('arena', layout.arena); setRect('hud', layout.hud);
  for (const [name, value] of Object.entries(layout.controls)) setRect(name, value);
  layout.rails.forEach((value, i) => setRect(`rail-${i}`, value));
  element.style.setProperty('--landscape-button-size', `${layout.buttonSize}px`);
  element.style.setProperty('--landscape-button-gap', `${layout.gap}px`);
}

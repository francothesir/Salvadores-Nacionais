import {SYS} from '../data/system.js';
const validDrawing = value => Number.isInteger(value) && value >= 0 && value < 12;
const throwPhaseDurations = {throwing: SYS.THROW.hold, throwEnd: 22};

/** Offline delivery validation; coverage includes the optional held subcycle. */
export function validateAuthoredTwelveTimeline(timeline, durationOrMove) {
  const errors = [];
  const move = durationOrMove && typeof durationOrMove === 'object' ? durationOrMove : null;
  const duration = move ? move.total : durationOrMove;
  if (!Number.isInteger(duration) || duration < 1) errors.push('Invalid simulation duration.');
  if (!Array.isArray(timeline?.sfToDrawing) || timeline.sfToDrawing.length !== duration || !Array.from(timeline.sfToDrawing).every(validDrawing)) errors.push('Expected one valid drawing index for each simulation frame.');
  if (timeline?.endPosture != null && timeline.endPosture !== 'crouch') errors.push('Unknown authored recovery posture.');
  if (timeline?.endPosture === 'crouch' && !move?.crouch) errors.push('Low recovery continuation requires a real crouching move.');
  if (timeline?.throwDirection != null && (timeline.throwDirection !== 'forward' || move?.type !== 'throw' || !timeline.phases?.throwing || !timeline.phases?.throwEnd)) errors.push('A forward-only release requires a real throw and explicit grip/release phases.');
  const hold = timeline?.hold;
  if (hold && (!Array.isArray(hold.drawings) || !hold.drawings.length || !Array.from(hold.drawings).every(validDrawing) || !Number.isInteger(hold.sfPerDrawing) || hold.sfPerDrawing < 1)) errors.push('Invalid held drawing subcycle.');
  if (hold && !move) errors.push('A held drawing subcycle requires real move metadata.');
  if (hold && move && !move.hold) errors.push('A held drawing subcycle requires a real held move.');
  let holdDrawings = hold?.drawings || [];
  if (hold && move?.hold) {
    if (!Number.isInteger(move.hold.at) || move.hold.at < 0 || move.hold.at >= duration || !Number.isInteger(move.hold.max) || move.hold.max < 0) errors.push('Invalid real hold bounds.');
    else if (Array.isArray(hold.drawings) && Number.isInteger(hold.sfPerDrawing) && hold.sfPerDrawing > 0) {
      // Core may render holdT from zero through max, inclusive. Longer art
      // cycles cannot claim coverage from positions the real hold never reaches.
      holdDrawings = hold.drawings.slice(0, Math.min(hold.drawings.length, Math.floor(move.hold.max / hold.sfPerDrawing) + 1));
    }
  }
  const phases = timeline?.phases;
  if (phases && (typeof phases !== 'object' || Array.isArray(phases))) errors.push('Invalid throw state phases.');
  if (phases && !move) errors.push('Throw state phases require real move metadata.');
  if (phases && move && move.type !== 'throw') errors.push('Throw state phases require a real throw move.');
  const phaseDrawings = [];
  if (phases && typeof phases === 'object' && !Array.isArray(phases)) for (const [state, phase] of Object.entries(phases)) {
    const length = throwPhaseDurations[state];
    if (!length || !Array.isArray(phase?.sfToDrawing) || phase.sfToDrawing.length !== length || !Array.from(phase.sfToDrawing).every(validDrawing)) errors.push('Invalid throw phase: ' + state);
    else phaseDrawings.push(...phase.sfToDrawing);
  }
  if (!errors.length) {
    const normalDrawings = timeline.sfToDrawing.filter((_, sf) => !(hold && move?.hold && sf === move.hold.at));
    if (new Set([...normalDrawings, ...holdDrawings, ...phaseDrawings]).size !== 12) errors.push('Some of the twelve drawings are unreachable.');
  }
  return errors;
}

/** Explicit art-only indices. Never advances a simulation or projectile clock. */
export function authoredTwelveProgress(f, animation) {
  const libraries = f.ch?.spriteArtTimelines;
  if (!libraries) return null;
  const attack = f.state === 'attack' && f.move;
  const action = attack ? 'golpe-' + f.moveKey + (f.move.isTurbo ? '-turbo' : '') : animation.name;
  let timeline = libraries[f.face < 0 ? 'left' : 'right']?.[action] ?? libraries.both?.[action];
  // Both post-grab states reset SF and clear moveKey. They use their own
  // authored phase, or the existing grip/recovery fallback, never preparation.
  if (f.state === 'throwing' || f.state === 'throwEnd') timeline = timeline?.phases?.[f.state];
  if (!timeline?.sfToDrawing?.length) return null;
  const artClock = animation.loop && Number.isFinite(animation.clock) ? animation.clock : f.sf;
  const sf = Number.isFinite(artClock) ? Math.max(0, Math.floor(artClock + 1e-7)) : 0;
  let index;
  if (attack && f.move.hold && sf === f.move.hold.at && timeline.hold) {
    const h = timeline.hold;
    if (!h.drawings?.length || !Number.isInteger(h.sfPerDrawing) || h.sfPerDrawing < 1) return null;
    index = h.drawings[Math.floor(Math.max(0, f.holdT || 0) / h.sfPerDrawing) % h.drawings.length];
  } else {
    const clock = f.state === 'blockstun' && animation.name.startsWith('defesa-') ? sf + 3 : sf;
    const at = animation.loop && !attack ? clock % timeline.sfToDrawing.length : Math.min(clock, timeline.sfToDrawing.length - 1);
    index = timeline.sfToDrawing[at];
  }
  // Interior point avoids floating-point rounding down at a cell boundary.
  return validDrawing(index) ? (index + .001) / 12 : null;
}

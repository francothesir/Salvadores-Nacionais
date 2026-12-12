import { animFor } from './anim.js';

/** Presentation-only opt-in. Missing actions retain their complete legacy path. */
export function authoredActionPacks(ch, library) {
  return [...new Set(Object.values(library[ch.id] || {}).flatMap(facings => Object.values(facings).map(item => item.pack)))];
}

export function authoredActionView(f, frame, library) {
  const actions = library[f.ch.id];
  if (!actions) return null;
  const direction = f.face < 0 ? 'left' : 'right';
  const ch = { ...f.ch, spriteProfile: 'twelve-frame', spriteLocalCycles: true,
    spriteRecovery: true, spriteTurboMoves: Object.keys(actions).filter(name => name.endsWith('-turbo')).map(name => name.slice(6, -6)),
    spriteStateVariants: { crumple: 'tonto-colapso', techrollBack: 'recuperacao-rolamento-tras' } };
  const view = { ...f, ch, spriteSource: f.spriteSource || f };
  const animation = animFor(view, frame);
  const item = actions[animation.name]?.[direction];
  if (!item) return null;
  // A forward release cannot illustrate a real backward throw. Keep the
  // complete legacy grip/release path for that independently authored gap.
  if (item.timeline?.throwDirection === 'forward' && f.throwDir < 0 &&
      (f.state === 'throwing' || f.state === 'throwEnd')) return null;
  ch.spriteScale = item.runtimeScale;
  ch.spriteStripScale = undefined;
  ch.spriteAlias = undefined;
  ch.spriteFacingPacks = { [direction]: item.pack };
  ch.spriteArtTimelines = { [direction]: { [animation.name]: item.timeline } };
  ch.spriteCycleFrames = { [animation.name]: item.cycleFrames };
  return { fighter: view, animation, item };
}

/** Keep an approved low endpoint as a stance, never as a live attack. */
export function authoredCrouchHoldView(f, low, library) {
  if (f.state !== 'crouch' || !low?.action || !low.move?.crouch) return null;
  const direction = f.face < 0 ? 'left' : 'right';
  const actions = library[f.ch.id];
  let action = low.action, item = actions?.[action]?.[direction];
  // A facing without that approved attack can use its independently authored
  // neutral stance, never a mirrored or borrowed attack drawing.
  if (item?.timeline?.endPosture !== 'crouch') { action = 'agachar'; item = actions?.agachar?.[direction]; }
  if (!item) return null;
  const map = item.timeline.sfToDrawing, index = map && map[map.length - 1];
  if (!Number.isInteger(index) || index < 0 || index >= 12) return null;
  const ch = { ...f.ch, spriteProfile: 'twelve-frame', spriteScale: item.runtimeScale,
    spriteAlias: undefined, spriteStripScale: undefined, spriteFacingPacks: { [direction]: item.pack } };
  return { fighter: { ...f, ch, spriteSource: f.spriteSource || f }, item,
    animation: { name: action, p: (index + .001) / 12, loop: false }, holdingCrouch: true };
}

/** Never switch an attack's art halfway through when a network decode finishes. */
export function createAuthoredActionSelector() {
  const episodes = new WeakMap();
  const jumpPhases = { prejump: 0, air: 1, land: 2 };
  return (f, candidate, ready) => {
    const owner = f.spriteSource || f;
    const sf = Math.max(0, f.sf || 0);
    const cycle = candidate?.animation.loop ? candidate.item.cycleFrames : 0;
    const loop = cycle ? Math.floor(sf / cycle) : 0;
    const jump = candidate?.animation.name === 'pulo' && candidate.item.timingMode === 'physics';
    const phase = jump ? jumpPhases[f.state] : undefined;
    const key = [phase == null ? f.state : 'jump', f.face, candidate?.animation.name || '', loop].join('/');
    let episode = episodes.get(owner);
    const nextJumpPhase = phase != null && episode?.phase != null && phase > episode.phase;
    if (!episode || episode.key !== key || phase < episode.phase || sf < episode.sf && !nextJumpPhase) {
      episode = { key, selected: !!candidate && ready, sf, phase };
      episodes.set(owner, episode);
    }
    if (episode.selected && !ready) episode.selected = false;
    episode.sf = sf;
    episode.phase = phase;
    return episode.selected && ready ? candidate : null;
  };
}

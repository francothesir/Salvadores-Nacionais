/** Quick map roll in fixed 60 Hz menu ticks. The draw is made once, before animation. */
export function createStageRoll(count, random = Math.random) {
  if (!Number.isInteger(count) || count < 1) throw new RangeError('Map count must be positive');
  const target = Math.min(count - 1, Math.max(0, Math.floor(random() * count)));
  // A complete pass, then a quick second pass ending on the sampled map.
  return { target, tick: 0, index: 0, hops: count + target + 1, count };
}
export function advanceStageRoll(roll) {
  roll.tick++;
  const hopTicks = Math.max(1, Math.min(3, Math.floor(42 / (2 * roll.count))));
  const hop = Math.floor(roll.tick / hopTicks);
  roll.index = Math.min(hop, roll.hops - 1) % roll.count;
  // Keep the complete pass and short result hold below 0.8 s for the current catalog.
  return roll.tick >= roll.hops * hopTicks + 6;
}

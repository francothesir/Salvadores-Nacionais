/** Bounded mobile backing resolution. Simulation, HUD and input stay at 60 Hz. */
export function createFrameBudget() {
  let samples = [], stable = 0, scale = 1;
  return {
    observe(ms, live) {
      if (!live || !Number.isFinite(ms) || ms > 250 || ms <= 0) { samples = []; stable = 0; return scale; }
      samples.push(ms);
      if (samples.length < 60) return scale;
      const slow = samples.filter(t => t > 22).length;
      if (slow >= 6) { scale = Math.max(0.625, scale - 0.125); stable = 0; }
      else if (slow <= 1 && ++stable >= 10) { scale = Math.min(1,scale + 0.125); stable = 0; }
      else if (slow > 1) stable = 0;
      samples = [];
      return scale;
    },
    status() { return { scale, samples: samples.length, stable }; },
  };
}

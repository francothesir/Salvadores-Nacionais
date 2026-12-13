/** Bounded encounter preparation. A timer alone never makes missing artwork playable. */
export function createMatchLoading({ tasks, canStart, onChange = () => {},
  graceMs = 2000, timeoutMs = 20000, pollMs = 100,
  now = () => performance.now(), schedule = setTimeout, unschedule = clearTimeout }) {
  let cancelled = false, timer = null, settled = 0;
  const started = now(), errors = [];
  let status = { phase: 'loading', degraded: false, errors: [], elapsedMs: 0 };
  const publish = next => { status = next; onChange({ ...status, errors: [...status.errors] }); };
  function inspect() {
    if (cancelled || status.phase !== 'loading') return;
    if (timer !== null) { unschedule(timer); timer = null; }
    const elapsedMs = Math.max(0, now() - started);
    let readiness;
    try { readiness = canStart(); }
    catch (error) { errors.push({ task: 'readiness', message: String(error?.message || error) }); readiness = { ready: false }; }
    const ready = readiness === true || readiness?.ready === true;
    if (ready && (settled === tasks.length || elapsedMs >= graceMs)) {
      publish({ phase: 'ready', degraded: settled !== tasks.length || errors.length > 0 || !!readiness?.degraded,
        errors: [...errors], elapsedMs, readiness });
    } else if (elapsedMs >= timeoutMs) {
      publish({ phase: 'failed', degraded: false, errors: [...errors], elapsedMs, readiness });
    } else timer = schedule(inspect, Math.min(pollMs, timeoutMs - elapsedMs));
  }
  for (const [index, task] of tasks.entries()) {
    Promise.resolve().then(() => typeof task === 'function' ? task() : task).then(
      () => { settled++; inspect(); },
      error => { settled++; errors.push({ task: index, message: String(error?.message || error) }); inspect(); });
  }
  inspect();
  return {
    get status() { return { ...status, errors: [...status.errors] }; },
    cancel() { cancelled = true; if (timer !== null) unschedule(timer); timer = null; },
  };
}

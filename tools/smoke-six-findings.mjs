// Diagnostic fixtures in an isolated Chromium profile; not a manual campaign.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
const output = 'artifacts/seis-problemas/browser'; mkdirSync(output, { recursive: true });
const port = process.env.SMOKE_PORT ? +process.env.SMOKE_PORT : await new Promise((resolve, reject) => {
  const probe = createServer(); probe.on('error', reject);
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['tools/dev-server.mjs', `--port=${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
let ready = false, log = ''; server.stdout.on('data', b => { log += b; ready = log.includes('Servidor de desenvolvimento'); });
server.stderr.on('data', b => { log += b; });
const results = [], errors = []; let browser;
const record = (id, result) => results.push({ id, ...result });
async function pageFor(context) {
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(base);
  await page.waitForFunction(() => window.__startupStatus?.phase === 'ready' && window.__app?.frame > 5, null, { timeout: 90000 });
  return page;
}
try {
  for (let i = 0; i < 100 && !ready; i++) await new Promise(r => setTimeout(r, 50));
  assert.ok(ready, log);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const denied = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await denied.addInitScript(() => Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Denied', 'SecurityError'); } }));
  const d = await pageFor(denied);
  await d.locator('[data-action="settings"]').click();
  await d.waitForFunction(() => __app.screen === 'settings');
  await d.locator('[data-action="back"]').click();
  assert.match(await d.locator('#accessible-menu').innerText(), /Progresso somente nesta aba/);
  await d.screenshot({ path: `${output}/storage-denied.png` }); record('SN-01', { started: true, optionsNavigated: true, warning: true });
  await denied.close();

  const quota = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  await quota.addInitScript(() => { Storage.prototype.setItem = function () { throw new DOMException('Quota', 'QuotaExceededError'); }; });
  const q = await pageFor(quota);
  const progress = await q.evaluate(() => {
    const app = __app; app.mode = 'story'; app.hero = 0; app.startStory();
    app.foe = __roster.BOSSES[0]; app.startFight(); app.st.phase = 'over'; app.st.winner = 0; app.overT = 101; app.tick();
    const saved = app.progress.franco; app.screen = 'title'; app.startStory();
    return { saved, resumedChapter: app.story.chapter + 1 };
  });
  assert.deepEqual(progress, { saved: 1, resumedChapter: 2 }); record('SN-02', progress);
  await quota.close();

  const normal = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await normal.addInitScript(() => {
    window.__qaPads = [];
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__qaPads });
  });
  const p = await pageFor(normal);
  const endings = await p.evaluate(async () => {
    const story = await import('/src/ui/story.js');
    const app = __app, messages = [];
    for (const [i, hero] of __roster.HEROES.entries()) {
      app.hero = i; app.story = story.createRunAt(hero.id, 6, 7); app.story.cleared = true; app.screen = 'storyMap'; app.render(performance.now());
      const text = document.querySelector('#accessible-menu [aria-live=polite]').textContent;
      if (text !== story.chapterCompletionMessage(app.story)) throw Error('Completion message differs');
      messages.push({ hero: hero.id, text });
    }
    return messages;
  });
  assert.equal(endings.length, 9); assert.ok(endings.every(e => /TURNÊ COMPLETA.*FINAL LIBERADO/.test(e.text)));
  await p.screenshot({ path: `${output}/tour-complete-portrait.png` });
  await p.setViewportSize({ width: 844, height: 390 });
  await p.screenshot({ path: `${output}/tour-complete-landscape.png` });
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.evaluate(() => { document.documentElement.classList.remove('touch'); __app.render(performance.now()); });
  assert.match(await p.locator('#accessible-menu [aria-live=polite]').textContent(), /TURNÊ COMPLETA/);
  await p.screenshot({ path: `${output}/tour-complete-desktop.png` }); record('SN-05', { endings, layouts: ['portrait', 'landscape', 'desktop'] });

  const timeout = await p.evaluate(async () => {
    const { createMatch, step } = await import('/src/core/match.js');
    const { applyHit } = await import('/src/core/combat.js');
    const all = [...__roster.HEROES, ...__roster.BOSSES];
    const result = transform => {
      const st = createMatch({ chars: ['dney', 'djabo'].map(id => all.find(c => c.id === id)) }); st.phase = 'fight'; st.timer = 1;
      const [hero, boss] = st.f; hero.hp *= .6; boss.hp *= .01;
      if (transform) { const m = hero.ch.moves['5L']; applyHit(st, hero, boss, { ...m.hits[0], dmg: 99999 }, { type: 'move', m }); }
      step(st); return { winner: st.roundWinner, form: boss.ch.form };
    };
    return { withoutHit: result(false), withHit: result(true) };
  });
  assert.equal(timeout.withoutHit.winner, 0); assert.equal(timeout.withHit.winner, 0); assert.equal(timeout.withHit.form, 2); record('SN-04', timeout);

  const controllers = await p.evaluate(async () => {
    // Independent real DOM app; the animation loop is not started, so each tick is observed exactly.
    const { createDevices, pollPad } = await import('/src/ui/devices.js');
    const { createApp } = await import('/src/ui/app.js');
    const canvas = document.createElement('canvas'); canvas.width = 1920; canvas.height = 1080;
    const devices = createDevices(window), app = createApp(canvas, devices);
    const pad = (index, id, held = []) => ({ index, id, connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: held.includes(i), value: +held.includes(i) })) });
    __qaPads = [pad(0, 'Original'), pad(1, 'Other player')]; pollPad(devices);
    app.mode = 'vs2'; app.slots = [0, 1]; app.startFight(); app.st.phase = 'fight'; const frame = app.st.frame;
    __qaPads = [__qaPads[1]]; pollPad(devices); app.tick();
    const disconnect = { paused: app.paused, advanced: app.st.frame - frame };
    __qaPads = [pad(0, 'Replacement', [0, 9]), __qaPads[0]]; pollPad(devices); app.tick();
    // A new index may explicitly confirm a replacement, but this cannot resume combat.
    const afterReconnect = app.paused;
    __qaPads[0] = pad(0, 'Replacement'); pollPad(devices); app.tick();
    __qaPads[0] = pad(0, 'Replacement', [9]); pollPad(devices); app.tick();
    if (app.paused) { __qaPads[0] = pad(0, 'Replacement'); pollPad(devices); app.tick(); __qaPads[0] = pad(0, 'Replacement', [9]); pollPad(devices); app.tick(); }
    if (app.paused) throw Error('Reconnection did not allow an explicit resume before hot-swap test');
    // Swap without any disconnected sample while fighting.
    __qaPads[0] = pad(0, 'New identity', [0, 9]); pollPad(devices); const before = app.st.frame; app.tick();
    return { disconnect, afterReconnect, hotSwap: { paused: app.paused, advanced: app.st.frame - before, missing: app.missingControllers.length, id: devices.pads[0].id, slots: app.slots } };
  });
  assert.deepEqual(controllers.disconnect, { paused: true, advanced: 0 }); assert.equal(controllers.afterReconnect, true);
  assert.equal(controllers.hotSwap.paused, true); assert.equal(controllers.hotSwap.advanced, 0); assert.equal(controllers.hotSwap.missing, 1); assert.deepEqual(controllers.hotSwap.slots, [0, 1]);
  record('SN-03/SN-06', controllers);
  assert.deepEqual(errors, []);
  writeFileSync(`${output}/result.json`, JSON.stringify({ browser: browser.version(), method: 'isolated browser contexts, diagnostic fixtures and simulated Gamepad API', results, pageErrors: errors }, null, 2));
  console.log('PASS: six findings in Chromium; denied/quota storage, time-up, eight endings, disconnect and same-index replacement.');
} finally { await browser?.close(); server.kill('SIGTERM'); }

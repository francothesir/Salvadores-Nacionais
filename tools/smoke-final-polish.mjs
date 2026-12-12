import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const out = process.env.POLISH_ARTIFACTS || 'artifacts/polimento';
const base = 'http://127.0.0.1:8891';
const server = spawn(process.execPath, ['tools/dev-server.mjs', '--port=8891'], { stdio: ['ignore', 'pipe', 'inherit'] });
await mkdir(out, { recursive: true });
let browser;
const errors = [];
const click = (page, id) => page.locator(`[data-action="${id}"]`).click();
const screen = (page, id) => page.waitForFunction(id => __app.screen === id, id);
const activeFight = page => page.waitForFunction(() => __app.screen === 'fight' && __app.st.phase === 'fight');
async function advancePages(page, id) {
  while (await page.evaluate(id => __app.screen === id, id)) {
    const n = await page.evaluate(() => __app.story.page);
    await click(page, 'next');
    await page.waitForFunction(([id, n]) => __app.screen !== id || __app.story.page !== n, [id, n]);
  }
}
try {
  await new Promise((resolve, reject) => {
    server.once('exit', code => reject(new Error(`Servidor encerrou: ${code}`)));
    server.stdout.on('data', chunk => { if (String(chunk).includes('Servidor de desenvolvimento')) resolve(); });
  });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 } });
  const p = await context.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', error => errors.push(error.message));
  await p.goto(base);
  await click(p, 'settings');
  await screen(p, 'settings');
  await click(p, 'back');
  await screen(p, 'title');

  await click(p, 'training');
  await screen(p, 'select');
  await p.screenshot({ path: `${out}/fundamentos-desktop.png` });
  await p.keyboard.press('o');
  await activeFight(p);
  assert.equal(await p.evaluate(() => __app.mode), 'tutorial');
  await p.evaluate(() => cancelAnimationFrame(__app.raf));
  const ticks = n => p.evaluate(n => { for (let i = 0; i < n; i++) __app.tick(); }, n);
  async function hold(key, n) { await p.keyboard.down(key); await ticks(n); await p.keyboard.up(key); }
  async function hit(key, move) {
    await p.keyboard.down(key);
    const found = await p.evaluate(move => {
      for (let i = 0; i < 100; i++) {
        __app.tick();
        if (__app.st.events.some(event => event.t === 'hit' && event.side === 0 && event.key === move)) return true;
      }
      return false;
    }, move);
    await p.keyboard.up(key);
    assert.ok(found, `A etapa acertou ${move}`);
  }
  await hold('d', 38);
  assert.equal(await p.evaluate(() => __app.lesson.index), 1);
  await hold('u', 105);
  assert.equal(await p.evaluate(() => __app.lesson.index), 2);
  await p.keyboard.down('s');
  await hit('j', '2L');
  await p.keyboard.up('s');
  await hit('k', '5M');
  await hit('l', '5H');
  await p.keyboard.down('d');
  await hit('i', '6S');
  await p.keyboard.up('d');
  await ticks(85);
  assert.equal(await p.evaluate(() => __app.lesson.index), 3);
  await hold('d', 40);
  await p.keyboard.down('s');
  await hit('l', '2H');
  await p.keyboard.up('s');
  await p.keyboard.down('w');
  assert.ok(await p.evaluate(() => { for (let i = 0; i < 45; i++) { __app.tick(); if (__app.st.f[0].y > 40) return true; } return false; }));
  await p.keyboard.up('w');
  await hit('j', 'jL');
  assert.deepEqual(await p.evaluate(() => __app.lesson.passed), [0, 1, 2, 3]);

  await p.reload({ waitUntil: 'domcontentloaded' });
  await click(p, 'training');
  for (const id of ['pick-1', 'confirm-selection', 'pick-0', 'confirm-selection', 'stage-belem', 'confirm-stage']) await click(p, id);
  await activeFight(p);
  await p.keyboard.press('Enter');
  await click(p, 'pause-1');
  const combo = p.locator('[data-action="combo-4"]');
  const bounds = await combo.boundingBox();
  assert.ok(bounds.y + bounds.height < 780);
  assert.match(await combo.textContent(), /Lado B/);
  await p.screenshot({ path: `${out}/belga-lista-completa.png` });
  await click(p, 'demo-4');
  console.log('Combo 5 acionado');
  assert.equal(await p.evaluate(() => __app.trial.combo.name), 'Lado B');

  await p.reload({ waitUntil: 'domcontentloaded' });
  for (const id of ['story', 'pick-0', 'confirm-selection']) await click(p, id);
  await screen(p, 'storyIntro');
  assert.equal(await p.locator('[data-action="skip-scene"]').count(), 0);
  await advancePages(p, 'storyIntro');
  console.log('Abertura concluída');
  await click(p, 'next');
  await screen(p, 'storyTalk');
  await advancePages(p, 'storyTalk');
  console.log('Diálogo concluído');
  await activeFight(p);
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => __app.paused);
  assert.match(await p.locator('#accessible-menu p[aria-live]').textContent(), /chicotada/);
  await p.screenshot({ path: `${out}/dica-chefe-pausa.png` });
  await click(p, 'pause-0');
  // Fixture de vitória para verificar persistência e replay sem interferir no combate.
  await p.evaluate(() => { __app.st.phase = 'over'; __app.st.winner = 0; __app.overT = 100; });
  await screen(p, 'storyEnd');
  await advancePages(p, 'storyEnd');
  await click(p, 'previous');
  await screen(p, 'title');
  await p.reload({ waitUntil: 'domcontentloaded' });
  for (const id of ['story', 'pick-0', 'confirm-selection']) await click(p, id);
  await screen(p, 'storyIntro');
  assert.equal(await p.locator('[data-action="skip-scene"]').count(), 0, 'A estreia no capítulo seguinte não pode ser pulada');
  await advancePages(p, 'storyIntro');
  await click(p, 'chapter-0');
  await click(p, 'next');
  await screen(p, 'storyIntro');
  await click(p, 'skip-scene');
  await screen(p, 'storyMap');
  await click(p, 'next');
  await screen(p, 'storyTalk');
  await click(p, 'skip-scene');
  await activeFight(p);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await click(p, 'settings');
  await click(p, 'gallery');
  const save = await p.evaluate(() => [localStorage.getItem('sn-historia'), localStorage.getItem('sn-historia-checkpoints')]);
  await click(p, 'open-scenes');
  await click(p, 'scene-1');
  await screen(p, 'storyTalk');
  await advancePages(p, 'storyTalk');
  await screen(p, 'sceneGallery');
  assert.deepEqual(await p.evaluate(() => [localStorage.getItem('sn-historia'), localStorage.getItem('sn-historia-checkpoints')]), save);
  await p.screenshot({ path: `${out}/galeria-cenas.png` });
  await p.evaluate(() => localStorage.setItem('sn-historia', JSON.stringify({ franco: 7 })));
  await p.reload({ waitUntil: 'domcontentloaded' });
  await click(p, 'settings');
  await click(p, 'gallery');
  await screen(p, 'gallery');
  await p.screenshot({ path: `${out}/epilogo-franco.png` });

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await context.storageState() });
  const m = await mobile.newPage();
  m.on('pageerror', error => errors.push(error.message));
  await m.goto(base);
  await click(m, 'training');
  await click(m, 'fundamentals');
  await activeFight(m);
  await m.locator('#lesson-panel [data-k="skip"]').tap();
  await m.waitForFunction(() => __app.lesson.index === 1);
  assert.match(await m.locator('#lesson-panel span').textContent(), /Segure DEF/);
  await m.screenshot({ path: `${out}/fundamentos-celular.png` });
  await m.reload();
  await click(m, 'settings');
  await click(m, 'gallery');
  await m.locator('#accessible-menu[data-ending-panel="true"]').waitFor();
  await m.screenshot({ path: `${out}/epilogo-celular.png` });
  assert.deepEqual(errors, []);
  console.log('PASS: Voltar, quatro lições, cinco combos, dica sem overlay, replay sem alterar save, pular visto, epílogo e toque.');
} finally {
  await browser?.close();
  server.kill();
}

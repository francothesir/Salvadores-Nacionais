import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const base = process.env.FIGHTER_AUDIO_BASE || 'http://127.0.0.1:8901';
const out = process.env.FIGHTER_AUDIO_OUT || 'artifacts/audio';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const errors = [], reports = {};
await mkdir(out, { recursive: true });

async function load(context, hero) {
  const p = await context.newPage();
  p.setDefaultTimeout(25000);
  p.on('pageerror', err => errors.push(err.message));
  console.log('Abrindo', hero);
  await p.goto(`${base}/?audioLab=${hero}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  console.log('HTML carregado', hero);
  await p.waitForFunction(() => __app?.vsReady && __app?.arenaWarm || __app?.screen === 'fight');
  if (await p.locator('[data-action="fight"]').count()) await p.locator('[data-action="fight"]').click();
  else await p.keyboard.press('Enter');
  if (await p.evaluate(() => __app.paused)) await p.locator('[data-action="pause-0"]').click();
  await p.waitForFunction(() => __app.screen === 'fight' && __app.st.phase === 'fight' && window.__fighterAudioStatus().ready);
  assert.equal(await p.evaluate(() => __app.st.f[0].ch.id), hero);
  console.log('Luta pronta e clips decodificados', hero);
  return p;
}

const stats = p => p.evaluate(() => __fighterAudioStatus());
const waitCue = (p, clip, times = 1) => p.waitForFunction(({ clip, times }) => (__fighterAudioStatus().counts[clip] || 0) >= times, { clip, times });
const idle = p => p.waitForFunction(() => ['idle', 'walk'].includes(__app.st.f[0].state) && __app.st.f[0].hitstop === 0);

try {
  console.log('Chromium iniciado');
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const preview = await desktop.newPage();
  console.log('Abrindo catálogo de sons');
  await preview.goto(`${base}/tools/audio-preview.html`, { waitUntil: 'domcontentloaded', timeout: 18000 });
  console.log('Catálogo aberto');
  const file = await preview.request.get(`${base}/src/audio/fighters/majis-power.wav`, { timeout: 15000 });
  assert.equal(file.status(), 200);
  assert.equal(file.headers()['content-type'], 'audio/wav');
  assert.ok((await file.body()).toString('ascii', 0, 4) === 'RIFF');
  assert.equal(await preview.getByText('Testar Majis').count(), 1);
  console.log('WAV servido');
  await preview.close();

  const majis = await load(desktop, 'majis');
  for (const [i, clip] of ['tremor-one', 'tremor-two', 'tremor-lock'].entries()) {
    await idle(majis);
    await majis.keyboard.press('KeyI', { delay: 40 });
    await waitCue(majis, 'majis-riff', i + 1);
    await waitCue(majis, clip);
  }
  assert.equal(await majis.evaluate(() => __app.st.f[1].state), 'frozen');
  await idle(majis);
  await majis.keyboard.down('ArrowRight');
  await majis.keyboard.press('KeyI', { delay: 40 });
  await majis.keyboard.up('ArrowRight');
  await waitCue(majis, 'majis-power');
  await majis.keyboard.press('Enter');
  await majis.waitForFunction(() => __app.paused && __fighterAudioStatus().active === 0);
  await majis.locator('[data-action="pause-4"]').click();
  await majis.waitForFunction(() => __stageAudioStatus().muted);
  await majis.locator('[data-action="pause-0"]').click();
  await idle(majis);
  await majis.keyboard.press('KeyI', { delay: 40 });
  await majis.waitForFunction(() => __app.st.f[0].moveKey === '5S' && __app.st.f[0].sf >= 13);
  assert.equal((await stats(majis)).counts['majis-riff'], 3);
  reports.majis = await stats(majis);
  console.log('Majis: riff, Power Chord, três estágios de Tremor, pausa e mudo');
  await majis.close();

  const belga = await load(desktop, 'belga');
  for (let level = 1; level <= 4; level++) {
    await idle(belga);
    await belga.keyboard.down('KeyD');
    await belga.waitForFunction(() => Math.abs(__app.st.f[1].x - __app.st.f[0].x) < 172);
    await belga.keyboard.up('KeyD');
    await belga.keyboard.press('KeyJ', { delay: 42 });
    await belga.waitForFunction(n => __app.st.f[0].res.bpm >= n, level);
    console.log('Belga alcançou BPM', level);
  }
  await waitCue(belga, 'belga-rise');
  assert.equal(await belga.evaluate(() => __app.st.f[0].res.bpm), 4);
  await waitCue(belga, 'belga-kick');
  await waitCue(belga, 'belga-snare');
  reports.belga = await stats(belga);
  console.log('Belga: quatro níveis, scratch, bumbo e caixa');
  await belga.keyboard.press('Enter');
  await belga.waitForFunction(() => __app.paused && __fighterAudioStatus().active === 0);
  const quiet = await stats(belga);
  await belga.waitForTimeout(650);
  assert.equal((await stats(belga)).played, quiet.played);
  await belga.close();

  const dney = await load(desktop, 'dney');
  await dney.keyboard.press('KeyI', { delay: 40 });
  await waitCue(dney, 'shot');
  await idle(dney);
  await dney.keyboard.down('ArrowDown');
  await dney.keyboard.press('KeyI', { delay: 40 });
  await dney.keyboard.up('ArrowDown');
  await waitCue(dney, 'reload');
  assert.equal((await stats(dney)).counts.shot, 1);
  reports.dney = await stats(dney);
  await dney.close();

  const options = await desktop.newPage();
  options.on('pageerror', err => errors.push(err.message));
  await options.goto(base, { waitUntil: 'domcontentloaded' });
  await options.locator('[data-action="settings"]').click();
  await options.locator('[data-action="audio"]').click();
  await options.waitForFunction(() => __stageAudioStatus().menuGain > .10);
  await options.locator('[data-action="volume-music-down"]').click();
  await options.locator('[data-action="volume-ambience-down"]').click();
  await options.keyboard.press('ArrowDown');
  await options.waitForFunction(() => __app.kcur === 2);
  await options.keyboard.press('ArrowLeft');
  await options.waitForFunction(() => JSON.parse(localStorage.getItem('sn-volume') || '{}').effects === 90);
  const levels = await options.evaluate(() => JSON.parse(localStorage.getItem('sn-volume')));
  assert.deepEqual(levels, { music: 90, ambience: 90, effects: 90 });
  await options.reload({ waitUntil: 'domcontentloaded' });
  await options.locator('[data-action="settings"]').click();
  await options.locator('[data-action="audio"]').click();
  assert.match(await options.locator('[data-action="volume-effects-down"]').innerText(), /90%/);
  await options.close();

  const stage = await load(desktop, 'dney');
  await stage.waitForFunction(() => {
    const audio = __stageAudioStatus();
    return audio.started && audio.musicGain > .89 && audio.musicGain < .91
      && audio.ambienceGain > .89 && audio.ambienceGain < .91 && audio.menuGain < .01;
  });
  reports.stage = await stage.evaluate(() => __stageAudioStatus());
  await stage.close();
  console.log('Dney, volumes persistentes, trilha de menu e mix de arena');

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const touch = await load(mobile, 'majis');
  const button = await touch.locator('[data-k="S"]').boundingBox();
  const cdp = await mobile.newCDPSession(touch);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: button.x + button.width / 2, y: button.y + button.height / 2 }] });
  await waitCue(touch, 'majis-riff');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitCue(touch, 'tremor-one');
  reports.touch = await stats(touch);
  await touch.screenshot({ path: `${out}/majis-touch.png` });
  assert.deepEqual(errors, []);
  for (const r of Object.values(reports)) assert.deepEqual(r.errors, []);
  await writeFile(`${out}/result.json`, JSON.stringify({ passed: true, reports, errors }, null, 2));
  console.log(JSON.stringify({ passed: true, reports, errors }));
} finally {
  await browser.close();
}

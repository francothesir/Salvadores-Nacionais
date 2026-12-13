import { chromium } from 'playwright-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { HERO_ART_ACTIONS } from '../src/data/hero-art-actions.js';
import { ALL } from '../src/data/characters/index.js';
import { installSpriteDrawCapture } from './lib/sprite-draw-capture.mjs';
import { installGeometryCapture,coreAttackOracle } from './validate-authored-attacks-browser.mjs';

const arg = (name, fallback) => process.argv.find(s => s.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const base = arg('base', 'http://127.0.0.1:8871');
const out = arg('out', process.env.SN_5L_BROWSER_OUT);
assert.ok(out, 'Pass --out=<exclusive evidence directory>.');
const heroes = arg('heroes', 'chapuh,dney,majis').split(',');
assert.ok(heroes.every(id => ['majis', 'chapuh', 'dney'].includes(id)));
const viewports = arg('viewports', 'desktop,mobile').split(',');
const extras = arg('extras', 'yes') !== 'no', smokeMs = Number(arg('smoke-ms', '6000'));
const mainCases = arg('main', 'yes') !== 'no';
assert.ok(smokeMs === 0 || smokeMs >= 5000 && smokeMs <= 8000);
await mkdir(out, { recursive: true });
const hash = b => createHash('sha256').update(b).digest('hex');
const report = { startedAt: new Date().toISOString(), base, browser: null, heroes, viewports,
  mode: 'Chrome headless; mobile emulation, not physical hardware', codeHash: hash(await readFile(new URL(import.meta.url))),
  htmlHash: hash(await readFile(new URL('../dist/salvadores-nacionais.html', import.meta.url))),
  scenarios: [], repeats: [], orientation: [], smoke: [], errors: [], requestsFailed: [], failures: [] };
const save = () => writeFile(out + '/result.json', JSON.stringify(report, null, 2) + '\n');
const touchStreams = new WeakMap();
const contactOracle=(id,face,gap,block=false)=>coreAttackOracle({id,key:'5L',face,gap,block,followTicks:80}).trace.flatMap(r=>r.events).filter(e=>['hit','block','perfect'].includes(e.t));
function standingBoundary(id,face){
  // Probe the current rules independently of browser input/rendering. Preserve
  // a one-unit in/out pair; old painted-envelope constants are not this build's reach.
  let inside=100,outside=650;assert.equal(contactOracle(id,face,inside).length,1);assert.equal(contactOracle(id,face,outside).length,0);
  while(outside-inside>1){const gap=Math.floor((inside+outside)/2);if(contactOracle(id,face,gap).length)inside=gap;else outside=gap;}
  return[inside,outside];
}
const browser = await chromium.launch({ executablePath: arg('chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'), headless: true });
report.browser = browser.version();

// Use the shared read-only geometry capture so both validators normalize
// mobile backing resolution and presentation zoom before comparing core units.

async function enterTraining(page, hero, mobile) {
  const click = id => mobile ? page.locator(`[data-action="${id}"]`).tap() : page.locator(`[data-action="${id}"]`).click();
  await click('training');
  const index = await page.evaluate(id => window.__roster.HEROES.findIndex(h => h.id === id), hero);
  await click('pick-' + index); await click('confirm-selection');
  await page.waitForFunction(() => __app.screen === 'selectFoe');
  const rival = await page.evaluate(() => __app.foes.findIndex(h => h?.id === 'trunks'));
  assert.ok(rival >= 0); await click('pick-' + rival); await click('confirm-selection');
  await page.waitForFunction(() => __app.screen === 'selectStage');
  await click('stage-belem'); await click('confirm-stage');
  await page.waitForFunction(() => __app.screen === 'fight' && __app.st.phase === 'fight');
  await page.evaluate(() => cancelAnimationFrame(__app.raf));
}

async function warmHero(page, id, mobile) {
  await page.evaluate(id => {
    const a = __app; cancelAnimationFrame(a.raf);
    a.hero = __roster.HEROES.findIndex(h => h.id === id); a.foe = __roster.HEROES.find(h => h.id === 'trunks');
    a.mode = 'training'; a.autoplay = null; a.p1brain = null; a.enterVs(); a.render();
  }, id);
  await page.waitForFunction(() => { __app.render(); return __app.vsReady && __app.arenaWarm; });
  for (const direction of ['right', 'left']) {
    const item = HERO_ART_ACTIONS[id]['golpe-5L'][direction];
    // Optional versus warmup can evict an unused strip from the bounded cache.
    // Request this exact facing by a real button pulse, then start the measured
    // episode afresh. A registered/preview-only strip is not native-art proof.
    await begin(page,id,direction==='right'?1:-1,1000);
    await press(page,mobile);await page.evaluate(()=>__snTick());await release(page,mobile);
    await page.waitForFunction(pack => {__app.render();return window.__spriteLoadStatus(pack)['golpe-5L'] === 'decoded';}, item.pack);
  }
}

async function begin(page, id, face, gap, block = false) {
  return page.evaluate(({ id, face, gap, block }) => {
    const a = __app; cancelAnimationFrame(a.raf); a.mode = 'training'; a.autoplay = null;
    a.hero = __roster.HEROES.findIndex(h => h.id === id); a.foe = __roster.HEROES.find(h => h.id === 'trunks');
    a.dummy = 0; a.boxes = true; a.startFight(); a.st.training = false; a.p1brain = null;
    a.render();
    for (let i = 0; i < 130 && a.st.phase === 'intro'; i++) a.tick();
    if (a.st.phase !== 'fight') throw Error('Intro did not enter fight.');
    // Let the real fifty-frame LUTEM overlay expire before photographing the
    // action. Never delete FX or advance an attack by assigning its SF.
    for (let i = 0; i < 60; i++) a.tick();
    // Settle the facing before warming guard. Teleporting across the rival
    // after holding back would manufacture a direction sequence/backdash.
    a.st.f[0].x = 1200; a.st.f[1].x = 1200 + face * gap; a.tick();
    a.dummy = block ? 1 : 0;
    if (block) for (let i = 0; i < 8; i++) a.tick();
    a.render();
    return { hp: a.st.f.map(f => f.hp), ginga: a.st.f[1].ginga, training: a.st.training, face: a.st.f[0].face };
  }, { id, face, gap, block });
}

async function press(page, mobile) {
  if (!mobile) return page.keyboard.down('j');
  const box = await page.locator('#btns [data-k="L"]').boundingBox(); assert.ok(box, 'LEVE must be visible');
  let stream = touchStreams.get(page);
  if (!stream) { stream = { client: await page.context().newCDPSession(page), pressed: false }; touchStreams.set(page, stream); }
  assert.equal(stream.pressed, false, 'a prior touch must be released before a new press');
  await stream.client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }] });
  stream.pressed = true;
}
async function release(page, mobile, allowOrientationCancel = false) {
  if (!mobile) return page.keyboard.up('j');
  const stream = touchStreams.get(page); if (!stream?.pressed) return;
  try { await stream.client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  catch (e) { if (!(allowOrientationCancel && e.message.includes('Must send a TouchStart'))) throw e; }
  finally { stream.pressed = false; }
}

async function episode(page, mobile, id, label, { late = false, screenshots = true, hold = false } = {}) {
  const move = ALL[id].moves['5L'], hit = move.hits[0], trace = [], captured = new Set();
  await press(page, mobile);
  try {
    const first = await page.evaluate(() => __snTick()); trace.push(first);
    assert.equal(first.state, 'attack', label + ' real input must start an attack');
    assert.equal(first.moveKey, '5L'); assert.equal(first.sf, 0);
    if (!hold) await release(page, mobile);
    for (let i = 0; i < 90; i++) {
      if (late && trace.at(-1).sf === hit.to - 1) await page.evaluate(() => {
        const f = __app.st.f[0]; __app.st.f[1].x = f.x + f.face * 180;
      });
      const row = await page.evaluate(() => __snTick()); trace.push(row);
      if (screenshots && row.state === 'attack' && row.sf >= hit.from && row.sf <= hit.to && !captured.has(row.sf)) {
        captured.add(row.sf); await page.screenshot({ path: `${out}/${label}-sf${row.sf}.png` });
      }
      if (row.state === 'idle') break;
    }
    assert.equal(trace.at(-1).state, 'idle', label + ' must return to idle');
    if (hold) for (let i = 0; i < 3; i++) trace.push(await page.evaluate(() => __snTick()));
  } finally { await release(page, mobile); }
  const attack = trace.filter(s => s.state === 'attack');
  const seen = new Set(), size = HERO_ART_ACTIONS[id]['golpe-5L'][trace[0].face < 0 ? 'left' : 'right'].runtimeScale * 768;
  for (const row of trace) {
    if (row.before.hitstop > 0) assert.equal(row.sf, row.before.sf, label + ' hitstop attacker SF');
    if (row.before.defenderHitstop > 0) assert.equal(row.defenderSf, row.before.defenderSf, label + ' hitstop defender SF');
    if (row.state !== 'attack') continue;
    const item = HERO_ART_ACTIONS[id]['golpe-5L'][row.face < 0 ? 'left' : 'right'];
    assert.ok(row.shared.length && row.geometry.length, label + ` SF${row.sf} lacks real native drawing`);
    for (const d of row.shared) { assert.ok(d.composited, label + ' body layer never reached the game'); assert.ok(Math.abs(d.width - size) < .001); }
    for (const d of row.geometry) {
      assert.ok(d.composited); assert.equal(d.index, item.timeline.sfToDrawing[row.sf]); seen.add(d.index);
      assert.ok(Math.abs(d.dest[0] + size / 2) < .001); assert.ok(Math.abs(d.dest[1] + size * 700 / 768) < .001);
      assert.ok(Math.abs(d.dest[2] - size) < .001 && Math.abs(d.dest[3] - size) < .001);
      assert.ok(Number.isFinite(d.root.x) && Number.isFinite(d.root.y));
      assert.ok(Math.abs(Math.hypot(d.matrixWorld[0],d.matrixWorld[1])-1)<.001&&Math.abs(Math.hypot(d.matrixWorld[2],d.matrixWorld[3])-1)<.001,label+' body scale stays fixed after backing/camera normalization');
      const margin=row.renderShake+.05;
      assert.ok(Math.abs(d.root.x-(row.position[0].x-row.camera))<=margin&&Math.abs(d.root.y-(930-row.position[0].y))<=margin,label+' actor root follows physical position after backing/camera normalization');
    }
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i), label + ' all twelve drawings must reach the composed game canvas');
  assert.deepEqual([...new Set(attack.map(s => s.sf))], Array.from({ length: move.total }, (_, i) => i));
  const events = trace.flatMap(s => s.events.map(e => ({ ...e, sf: s.sf, state: s.state })));
  assert.equal(events.filter(e => e.t === 'move' && e.side === 0 && e.key === '5L').length, 1);
  return { trace, indices: [...seen].sort((a, b) => a - b), events, final: trace.at(-1) };
}

async function scenario(page, mobile, viewport, id, face, kind, gap, expected, { late = false, screenshot = false } = {}) {
  const label = `${viewport}-${id}-${face > 0 ? 'right' : 'left'}-${kind}`;
  const requestedExpected=expected;
  if(kind==='block'){
    const contacts=contactOracle(id,face,gap,true);
    // Dummy1 crouch-guards mids. A fist passing above that hurtbox is a real
    // whiff, not standing-block coverage and not permission to stretch a hitbox.
    assert.ok(contacts.length<=1);expected=contacts[0]?.t||'whiff';
    if(expected==='perfect')expected='block';
  }
  const initial = await begin(page, id, face, gap, kind === 'block'); assert.equal(initial.training, false); assert.equal(initial.face, face);
  const run = await episode(page, mobile, id, label, { late, screenshots: screenshot });
  const evidence = { viewport, id, face, kind, expected, requestedExpected, guardPolicy:kind==='block'?'real dummy1 crouching guard; standing block not certified':undefined, gap, initial, ...run, assertionsPassed: false };
  report.scenarios.push(evidence); await save(); // retain the full trace if a following assertion fails
  const contacts = run.events.filter(e => ['hit', 'block', 'perfect'].includes(e.t));
  const hit = ALL[id].moves['5L'].hits[0];
  assert.equal(contacts.length, expected === 'whiff' ? 0 : 1, label + ' contact count');
  if (expected === 'hit') {
    assert.equal(contacts[0].t, 'hit'); assert.equal(contacts[0].key, '5L'); assert.equal(contacts[0].dmg, hit.dmg);
    assert.equal(initial.hp[1] - run.final.hp[1], hit.dmg);
    assert.equal(contacts[0].sf, late ? hit.to : hit.from);
  } else if (expected === 'block') {
    assert.equal(contacts[0].t, 'block'); assert.equal(initial.hp[1], run.final.hp[1]); assert.ok(run.final.ginga < initial.ginga);
  } else assert.equal(initial.hp[1], run.final.hp[1]);
  evidence.assertionsPassed = true;
  await save(); console.log('PASS', label);
}

async function repeat(page, mobile, viewport, id) {
  const initial = await begin(page, id, 1, 180), episodes = [];
  for (const [index, face] of [1, -1, 1].entries()) {
    if (index) await page.evaluate(face => {
      for (let i = 0; i < 45; i++) __app.tick();
      __app.st.f[0].x = 1200; __app.st.f[1].x = 1200 + face * 180; __app.tick(); __app.render();
    }, face);
    episodes.push(await episode(page, mobile, id, `${viewport}-${id}-repeat-${index}`, { hold: index === 0, screenshots: false }));
  }
  assert.equal(episodes.at(-1).final.hp[1], initial.hp[1] - 3 * ALL[id].moves['5L'].hits[0].dmg);
  report.repeats.push({ viewport, id, initial, episodes }); await save();
}

async function orientation(page, id) {
  await begin(page, id, 1, 180); await press(page, true); await page.evaluate(() => __snTick());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => __app.mobilePortrait && !__app.systemPaused && !__app.paused);
  const portrait = await page.evaluate(() => { const f=__app.st.frame;for(let i=0;i<20;i++)__app.tick();__app.render();return {before:f,after:__app.st.frame,pressedTouchButtons:document.querySelectorAll('#touch .on').length}; });
  assert.ok(portrait.after>portrait.before,'portrait keeps combat running');assert.equal(portrait.pressedTouchButtons,0);
  const released=await page.evaluate(()=>__snTick());assert.equal(released.input[0].L,0,'rotation releases actual held input');
  await release(page,true,true);await page.screenshot({path:out+'/portrait-playing.png'});
  await page.setViewportSize({width:844,height:390});await page.waitForFunction(()=>!__app.mobilePortrait&&!__app.systemPaused&&!__app.paused);
  const resumed=await page.evaluate(()=>__snTick());assert.equal(resumed.input[0].L,0);
  assert.ok(resumed.frame>portrait.after,'rotation back keeps the same combat running');
  const layout = await page.evaluate(() => [...document.querySelectorAll('#btns button,#tpause')].map(el => {
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    return { key: el.dataset.k, x: r.x, y: r.y, width: r.width, height: r.height,
      inside: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      reachable: document.elementFromPoint(x, y)?.closest('button') === el };
  }));
  assert.ok(layout.every(b => b.inside && b.reachable), 'touch buttons must be on-screen and reachable after rotation');
  await page.screenshot({ path: out + '/landscape-resumed.png' }); report.orientation.push({ portrait, resumed, layout }); await save();
}

try {
  for (const viewport of viewports) {
    const mobile = viewport === 'mobile'||viewport==='portrait'; assert.ok(mobile || viewport === 'desktop');
    const context = await browser.newContext({ viewport: viewport==='portrait'?{width:390,height:844}:mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
      isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(120000);
    page.on('pageerror', e => report.errors.push({ viewport, message: e.message }));
    page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) report.errors.push({ viewport, status: r.status(), url: r.url() }); });
    page.on('requestfailed', r => report.requestsFailed.push({ viewport, url: r.url(), failure: r.failure()?.errorText }));
    await page.goto(base + '/dist/salvadores-nacionais.html?boxes=1' + (mobile ? '&touch=1' : ''), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => __app?.frame > 5 && !document.getElementById('loading'));
    await enterTraining(page, heroes[0], mobile);
    const widths = [...new Set(heroes.flatMap(id => ['left', 'right'].map(direction => HERO_ART_ACTIONS[id]['golpe-5L'][direction].runtimeScale * 768)))];
    await page.evaluate(installSpriteDrawCapture, { drawsKey: '__snDraws', compositesKey: '__snLayers', renderWidths: widths, cellSize: 768 });
    await page.evaluate(installGeometryCapture, { widths });
    for (const id of heroes) {
      await warmHero(page, id, mobile);
      if (mainCases) for (const face of [1, -1]) for (const kind of ['hit', 'block', 'whiff']) await scenario(page, mobile, viewport, id, face, kind, kind === 'whiff' ? 650 : 180, kind, { screenshot: true });
      if (extras) {
        for (const face of [1, -1]) {
          const gaps=standingBoundary(id,face);
          await scenario(page, mobile, viewport, id, face, 'border-in', gaps[0], 'hit');
          await scenario(page, mobile, viewport, id, face, 'border-out', gaps[1], 'whiff');
          await scenario(page, mobile, viewport, id, face, 'late-contact', 650, 'hit', { late: true, screenshot: true });
        }
        await repeat(page, mobile, viewport, id);
      }
    }
    if (viewport==='mobile') await orientation(page, heroes.at(-1));
    if (smokeMs) {
      await page.evaluate(() => { const a = __app; a.playtest.begin({ source: 'automated-browser-cpu-smoke' });
        a.mode = 'versus'; a.autoplay = true; a.startFight(); a.st.training = false;
        for (let i = 0; i < 130 && a.st.phase === 'intro'; i++) a.tick(); a.run(); });
      await page.waitForTimeout(smokeMs);
      const smoke = await page.evaluate(() => { cancelAnimationFrame(__app.raf); __app.playtest.stop(); return { frame: __app.st.frame, phase: __app.st.phase, hp: __app.st.f.map(f => f.hp), recording: __app.playtest.export() }; });
      assert.ok(smoke.frame > 100, 'live RAF smoke must advance the real match');
      report.smoke.push({ viewport, durationMs: smokeMs, ...smoke }); await page.screenshot({ path: `${out}/${viewport}-cpu-smoke.png` }); await save();
    }
    await context.close();
  }
  assert.deepEqual(report.errors, [], 'page errors or HTTP asset errors invalidate the result');
  assert.deepEqual(report.requestsFailed.filter(r => r.failure !== 'net::ERR_ABORTED'), [], 'failed asset requests invalidate the result');
  report.passed = true; console.log(`PASS: ${report.scenarios.length} asserted scenarios, ${report.repeats.length} repetition/alternation series; real inputs and composed native drawings.`);
} catch (e) {
  report.passed = false; report.failures.push({ message: e.message, stack: e.stack });
  console.error(e); process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString(); report.htmlHashAtEnd = hash(await readFile(new URL('../dist/salvadores-nacionais.html', import.meta.url)));
  if (report.htmlHashAtEnd !== report.htmlHash) { report.passed = false; report.failures.push({ message: 'HTML changed during run; mixed-build evidence is not accepted.' }); process.exitCode = 1; }
  await save(); await browser.close();
}

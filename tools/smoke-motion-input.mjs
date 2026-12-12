import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const [url, output] = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const results = [];
const errors = [];

try {
  for (const hero of ['majis', 'chapuh', 'dney']) {
    const page = await browser.newPage({viewport: {width: 1280, height: 720}});
    page.setDefaultTimeout(20000);
    try {
      page.on('pageerror', error => errors.push(String(error)));
      await page.goto(url);
      await page.waitForFunction(() => window.__app?.frame > 5 && !document.getElementById('loading'));
      const choose = id => page.locator(`[data-action="${id}"]`).click();
      await choose('training');
      const index = await page.evaluate(id => __roster.HEROES.findIndex(ch => ch.id === id), hero);
      await choose('pick-' + index);
      await choose('confirm-selection');
      const opponent = await page.evaluate(() => __app.foes.findIndex(ch => ch.id === 'trunks'));
      await choose('pick-' + opponent);
      await choose('confirm-selection');
      await choose('stage-belem');
      await choose('confirm-stage');
      await page.waitForFunction(() => __app.screen === 'fight' && __app.st?.phase === 'fight');

      const observed = {};
      const waitState = async (label, state, facingMotion = null, crouch = null) => {
        const result = await page.waitForFunction(({state, facingMotion, crouch}) => {
          const fighter = __app.st.f[0];
          if (fighter.state !== state || (crouch !== null && fighter.crouchBlock !== crouch)) return null;
          if (facingMotion !== null && Math.sign(fighter.vx * fighter.face) !== facingMotion) return null;
          return {frame: __app.st.frame, x: fighter.x, y: fighter.y, sf: fighter.sf};
        }, {state, facingMotion, crouch}, {polling: 'raf', timeout: 4500});
        observed[label] = await result.jsonValue();
      };
      const release = async key => {
        await page.keyboard.up(key);
        await waitState('idle', 'idle');
      };
      const advance = async total => {
        const start = await page.evaluate(() => __app.st.frame);
        await page.waitForFunction(target => __app.st.frame >= target, start + total, {polling: 'raf'});
      };

      await page.keyboard.down('ArrowLeft');
      await waitState('backwalk', 'walk', -1);
      await release('ArrowLeft');
      await page.keyboard.down('ArrowRight');
      await waitState('walk', 'walk', 1);
      await release('ArrowRight');
      // Step out of the double-tap window from the preceding walk.
      await advance(24);
      const dash = await page.evaluate(() => new Promise((resolve, reject) => {
        const fighter = __app.st.f[0];
        const expiry = performance.now() + 5000;
        const emit = (type) => window.dispatchEvent(new KeyboardEvent(type, {code: 'ArrowRight'}));
        const afterSimulation = (condition, next) => {
          if (condition()) next();
          else if (performance.now() >= expiry) reject(Error('The double tap did not enter dash.'));
          else requestAnimationFrame(() => afterSimulation(condition, next));
        };
        emit('keydown');
        afterSimulation(() => fighter.buf.fwd, () => {
          emit('keyup');
          afterSimulation(() => !fighter.buf.fwd, () => {
            emit('keydown');
            afterSimulation(() => fighter.state === 'dash', () => {
              const dashFrame = __app.st.frame;
              afterSimulation(() => fighter.state === 'run' && fighter.vx * fighter.face > 0, () => {
                resolve({dashFrame, runFrame: __app.st.frame});
              });
            });
          });
        });
      }));
      assert.ok(dash.dashFrame < dash.runFrame);
      observed.dashAndRun = dash;
      // Release the same logical key registered by the double tap.
      await release('ArrowRight');
      await page.keyboard.down('ArrowUp');
      await waitState('air', 'air');
      await page.keyboard.up('ArrowUp');
      await waitState('afterJump', 'idle');
      assert.ok(observed.afterJump.frame > observed.air.frame && observed.afterJump.y === 0);
      await page.keyboard.down('KeyU');
      await waitState('standGuard', 'guard', 0, false);
      await page.keyboard.down('ArrowDown');
      await waitState('crouchGuard', 'guard', 0, true);
      await page.keyboard.up('ArrowDown');
      await release('KeyU');

      results.push({hero, observed});
      console.log(hero, 'walk, backwalk, dash, run, jump, stand and crouch guard');
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(errors, []);
  await writeFile(output, JSON.stringify({passed: true, results}, null, 2) + '\n');
} finally {
  await browser.close();
}

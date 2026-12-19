import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step } from '../../src/core/match.js';
import { ALL } from '../../src/data/characters/index.js';
import { animFor } from '../../src/render/anim.js';
import { fightCameraView, cameraPoint, fighterCameraBounds } from '../../src/render/fight-camera.js';
import { pushedWalkView } from '../../src/render/locomotion-clock.js';
import { spriteProgress } from '../../src/render/sprite-timing.js';

function training() {
  const st = createMatch({ chars:[ALL.cica, ALL.franco], training:true, seed:10 });
  st.phase = 'fight';
  return st;
}

for (const side of [0, 1]) test('Pulo comum de P'+(side+1)+' preserva a escala do oponente do início ao pouso', () => {
  for (const options of [{}, { compactHud:true }, { portrait:true }, { externalHud:true, viewportWidth:1210 }]) {
    const st = training();
    let view = fightCameraView(st.f, null, 16, options);
    const zoom = view.zoom, jumper = st.f[side];
    let apex = 0;
    for (let tick = 0; tick < 65; tick++) {
      const cmd = tick === 1 ? { y:1 } : {};
      step(st, side ? {} : cmd, side ? cmd : {});
      view = fightCameraView(st.f, view, 16, options);
      apex = Math.max(apex, jumper.y);
      assert.equal(view.zoom, zoom);
      assert.ok(cameraPoint(view, jumper.x, fighterCameraBounds(jumper).top).y >= view.safeTop);
    }
    assert.ok(apex > 300);
    assert.equal(jumper.y, 0);
  }
});

test('O parceiro recua com os pés quando a colisão desloca seu corpo em repouso', () => {
  const st = training(), [a,b] = st.f;
  a.x = 900;
  b.x = 1050;
  const seen = new Set();
  for (let tick = 0; tick < 80; tick++) {
    step(st, { x:1 }, {});
    const f = pushedWalkView(b);
    assert.equal(b.state, 'idle');
    assert.equal(b.vx, 0);
    assert.equal(pushedWalkView(b).state, f.state);
    if (f.state !== 'walk') continue;
    const anim = animFor(f, st.frame);
    assert.equal(anim.name, 'andar-tras');
    seen.add(Math.floor(spriteProgress(f, anim) * 12));
  }
  assert.equal(seen.size, 12);
  step(st, {}, {});
  assert.equal(pushedWalkView(b), b);
});

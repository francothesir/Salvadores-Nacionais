import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { ALL } from '../../src/data/characters/index.js';
import { PORTRAIT_FRAMING } from '../../src/data/portrait-framing.js';
import { portraitGeometry, portraitSourceAsset } from '../../src/render/portrait-framing.js';
import { shadeRyuchi, portraitPalette } from '../../src/render/portrait-palette.js';
import { paintSpeech, drawPaintSpeech } from '../../src/render/paint-speech.js';
import { fightCameraView } from '../../src/render/fight-camera.js';

test('Ciça keeps her ponytail inside the selection, dialogue and VS frames', () => {
  for (const [width, height, kind] of [[112,149,'portrait'], [264,284,'portrait'],
    [600,800,'portrait'], [645,860,'portrait'], [105,180,'portrait'], [64,64,'icon']]) {
    const key = kind + '-cica';
    assert.equal(portraitSourceAsset(key), 'portrait-cica');
    const box = portraitGeometry(768,1024,width,height,PORTRAIT_FRAMING[key],kind);
    assert.ok(box.x >= 0 && box.x + box.width <= width);
    assert.ok(box.y >= height * .05);
    assert.ok(Math.abs(box.x + .535 * box.width - width / 2) < 1);
    assert.ok(box.y + .51 * box.height < height, 'chin remains visible');
    assert.equal(box.width / box.height, .75);
  }
});

test('Ryuchi portrait and icon darken the cheeks without tinting the cap, jacket or alpha', async () => {
  for (const dir of ['icons','portraits']) {
    const {data, info:{width,height}} = await sharp('production/ui/comic-v1/'+dir+'/ryuchi.webp')
      .ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const original = Buffer.from(data);
    shadeRyuchi(data, width, height);
    const cheek = (Math.floor(width*.53)*width + Math.floor(width*.37))*4;
    assert.ok(data[cheek] < original[cheek]);
    assert.ok(data[cheek] >= original[cheek] * .9);
    assert.deepEqual(data.subarray(0,width*4*Math.floor(width*.28)),original.subarray(0,width*4*Math.floor(width*.28)));
    // The square avatar ends at the neck. Sample the shoulders on either
    // side, and the lower jacket on the taller portrait.
    for (let y = Math.floor(width*.92); y < height; y++) {
      const start = y*width*4, end = start+width*4;
      const side = Math.floor(width*.28)*4;
      assert.deepEqual(data.subarray(start,start+side),original.subarray(start,start+side));
      assert.deepEqual(data.subarray(end-side,end),original.subarray(end-side,end));
    }
    if (height > width) assert.deepEqual(data.subarray(-width*4*8),original.subarray(-width*4*8));
    for (let i=3;i<data.length;i+=4) assert.equal(data[i],original[i]);
  }
  for (const id of ['ryuchi','portrait-franco','icon-cica']) {
    const source = {};
    assert.equal(portraitPalette(id, source), source);
  }
});

test('pintei follows Franco on either side from the second burst until recovery ends', () => {
  const move = ALL.franco.moves.SA1;
  assert.equal(move.name, 'Explosão de tinta');
  assert.equal(move.cost.super, 1000);
  assert.equal(ALL.franco.moves.SA3.name, 'Obra-Prima');
  for (const face of [-1,1]) {
    const f = { x:face>0?60:2540, y:0, state:'attack', face, ch:ALL.franco, moveKey:'SA1', move };
    const camera = fightCameraView([f], null, 16, {viewportWidth:900,externalHud:true});
    f.sf = move.hits[1].from-1;
    assert.equal(paintSpeech(f, camera), null);
    f.sf++;
    const box = paintSpeech(f, camera);
    assert.ok(box.x >= 110 && box.x <= camera.viewportWidth-110);
    assert.ok(box.y-50 >= camera.safeTop);
    const drawn = [];
    const context = new Proxy({fillText:str=>drawn.push(str)}, {get:(obj,key)=>obj[key] ?? (()=>{})});
    drawPaintSpeech(context, f, camera);
    assert.deepEqual(drawn,['pintei']);
    for (const change of [{sf:move.total},{state:'hitstun'},{moveKey:'SA3'},{ch:ALL.chapuh}]) {
      assert.equal(paintSpeech({...f,...change},camera), null);
    }
  }
});

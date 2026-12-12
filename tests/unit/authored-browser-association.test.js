import test from 'node:test';
import assert from 'node:assert/strict';
import {actorBodyDraws} from '../../tools/validate-authored-attacks-browser.mjs';
const row=(shake,x,y)=>({position:[{x:1200,y:0},{x:2200,y:0}],camera:680,renderShake:shake,geometry:[{root:{x:520+x,y:930+y}}]});
test('camera-shaken native actor remains associated diagonally without accepting a displaced physical root',()=>{
  assert.equal(actorBodyDraws(row(22,17,-13)).length,1);
  assert.equal(actorBodyDraws(row(22,-22,22)).length,1);
  assert.equal(actorBodyDraws(row(22,23,0)).length,0);
  assert.equal(actorBodyDraws(row(22,0,23)).length,0);
  assert.equal(actorBodyDraws(row(0,.001,-.001)).length,1);
  assert.equal(actorBodyDraws(row(0,1,0)).length,0);
  const rival=row(22,1000,0);assert.equal(actorBodyDraws(rival).length,0);
  const missing=row(0,0,0);delete missing.renderShake;assert.throws(()=>actorBodyDraws(missing),/shake amplitude/);
});

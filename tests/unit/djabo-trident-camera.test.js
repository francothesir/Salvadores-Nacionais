import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../../src/core/match.js';
import {HEROES,BOSSES} from '../../src/data/characters/index.js';
import {demon} from '../../src/data/characters/djabo.js';
import {fightCameraView,cameraPoint} from '../../src/render/fight-camera.js';

// Reviewed native art: djabo-politico/pulo drawing6 has alpha y45 in a768px
// cell anchored at700. Its trident reaches655 units above the physical pivot.
// This independent art extent exposed a real top crop at the normal291.7px apex.
const tridentHeight=655;
for(const ch of [BOSSES.find(c=>c.id==='djabo'),demon])for(const side of [0,1])test(`normal ${ch.form===2?'demon':'politician'} jump keeps the authored trident inside portrait (${side})`,()=>{
 const chars=side?[HEROES[0],ch]:[ch,HEROES[0]],s=createMatch({chars,seed:7,training:true});s.phase='fight';s.freeze=0;
 let view=null,maxY=0;
 for(let frame=0;frame<85;frame++){
  step(s,side?{}:{y:frame===0?1:0},side?{y:frame===0?1:0}:{});
  const snapshot=JSON.stringify(s);view=fightCameraView(s.f,view,1000/60,{portrait:true});assert.equal(JSON.stringify(s),snapshot);
  const f=s.f[side];maxY=Math.max(maxY,f.y);
  assert.ok(cameraPoint(view,f.x,930-f.y-tridentHeight).y>=view.safeTop-0.01,'full accessory clears the top safe area');
 }
 assert.ok(maxY>280,'exercise the actual normal jump apex');
});

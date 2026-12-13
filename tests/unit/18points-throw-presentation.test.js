import test from 'node:test';
import assert from 'node:assert/strict';
import {HEROES,BOSSES} from '../../src/data/characters/index.js';
import {createMatch,step} from '../../src/core/match.js';
import {throwPresentation} from '../../src/render/throw-presentation.js';
import {animFor} from '../../src/render/anim.js';
import {spriteProgress} from '../../src/render/sprite-timing.js';

test('paired backward presentation reaches the real release with no195px visual snap, all kits and facings',()=>{
 for(const ch of [...HEROES,...BOSSES])for(const face of [1,-1])for(const edge of [false,true]){
  // Arena-specific boss leashes can move a fighter out of this artificial
  // edge fixture before it can grab. Isolate the shared throw contract while
  // retaining the real character's move and presentation metadata.
  const st=createMatch({chars:[{...ch,mech:undefined},HEROES[1]],training:true});st.phase='fight';
  const [a,b]=st.f;a.face=face;a.x=edge?(face===1?110:2490):1300;b.x=a.x+face*145;
  let lastHeld,lastThrown,release,maximumLift=0;
  for(let t=0;t<45;t++){
   step(st,{x:-face,T:t===0?1:0},{});
   const before=JSON.stringify(st);
   const views=throwPresentation(st);
   assert.equal(JSON.stringify(st),before,'presentation cannot mutate simulation');
   const view=views.get(b);
   if(b.state==='thrown'&&view){
    assert.ok(view.x>=110&&view.x<=2490);maximumLift=Math.max(maximumLift,view.y);
    lastThrown=view;
    if(a.sf<=10){lastHeld=view;assert.equal(view.y,0,'escape window stays grounded');assert.equal(view.gripped,true);assert.ok(['dano-baixo','dano-alto'].includes(view.sprite.name));}
    else assert.equal(view.phase,'release');
    const renderView={...b,spriteThrowPose:view.sprite};assert.equal(animFor(renderView,t).name,view.sprite.name);assert.equal(spriteProgress(renderView,animFor(renderView,t)),(view.sprite.index+.001)/view.sprite.frames);
   }else if(lastHeld&&!release&&a.state==='throwEnd'){release=view||{x:b.x,y:b.y};}
  }
  assert.ok(lastHeld&&release,`${ch.id} face${face} edge${edge}: throw must execute`);
  assert.ok(Math.abs(lastThrown.x-release.x)<.001,`${ch.id}: release x continuous`);
  assert.ok(Math.abs(lastThrown.y-release.y)<=1.001,`${ch.id}: release height continuous`);
  assert.ok(maximumLift>100,'backward presentation clears the shoulder');
 }
});

test('escape immediately removes both paired presentation transforms',()=>{
 const st=createMatch({chars:[HEROES[0],HEROES[1]],training:true});st.phase='fight';st.f[0].x=1200;st.f[1].x=1345;
 let held=false,escaped=false;
 for(let t=0;t<25;t++){
  step(st,{x:-1,T:t===0?1:0},{T:t===10?1:0});
  const view=throwPresentation(st);if(view.size)held=true;
  if(st.f.some(f=>f.state==='tech')){escaped=true;assert.equal(view.size,0);}
 }
 assert.ok(held&&escaped);
});

test('every native throw pack declares valid held/pull/release drawings and both authored sides resolve independently',async()=>{
 const {THROW_ART_PROFILES,throwArtProfile}=await import('../../src/render/throw-art-profiles.js');
 assert.equal(Object.keys(THROW_ART_PROFILES).length,19);
 for(const [key,p]of Object.entries(THROW_ART_PROFILES)){
  for(const cell of [p.hold,p.pull,p.release,...(p.back==null?[]:[p.back])])assert.ok(Number.isInteger(cell)&&cell>=0&&cell<p.frames,key);
  assert.notEqual(p.hold,p.release,`${key}: grip and release must be real different drawings`);
  assert.ok(p.clinch.right>=80&&p.clinch.right<=220,key);
 }
 for(const ch of [...HEROES,...BOSSES])for(const face of[1,-1]){
  const f={ch,face},before=JSON.stringify(f),art=throwArtProfile(f);
  assert.ok(THROW_ART_PROFILES[art.key],`${ch.id} requires a calibrated native grip`);
  if(ch.spriteFacingPacks?.left&&face<0)assert.ok(art.pack.endsWith('-esquerda'));
  assert.equal(JSON.stringify(f),before);
 }
});

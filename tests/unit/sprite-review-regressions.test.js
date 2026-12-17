import test from 'node:test';
import assert from 'node:assert/strict';
import {ALL} from '../../src/data/characters/index.js';
import {HERO_ART_ACTIONS} from '../../src/data/hero-art-actions.js';
import {applyHeroArtReview,HERO_ART_REJECTIONS} from '../../src/data/hero-art-review.js';
import {registerSprites,drawSprite} from '../../src/render/sprites.js';
import {spriteProgress} from '../../src/render/sprite-timing.js';

test('rejected Dney poses keep the complete original action even with HD decoded, both facings',async t=>{
 const old=globalThis.Image;t.after(()=>{globalThis.Image=old;});
 globalThis.Image=class{naturalWidth=3072;naturalHeight=768;set src(url){this.url=url;queueMicrotask(()=>this.onload());}};
 const actions=Object.keys(HERO_ART_REJECTIONS.dney),urls=Object.fromEntries(actions.map(a=>[a,'legacy/'+a]));
 await registerSprites('dney',urls,{frames:4,cellSize:768,trueAlpha:true,material:false});
 for(const pack of ['dney-hd12','dney-hd12-esquerda'])await registerSprites(pack,Object.fromEntries(actions.map(a=>[a,'rejected/'+a])),{frames:12,cellSize:768,trueAlpha:true,material:false});
 for(const face of [-1,1])for(const action of actions){
  const key=action.slice(6).replace(/-turbo$/,''),base=ALL.dney.moves[key];
  const move=action.endsWith('-turbo')?base.turbo:base;
  const f={ch:ALL.dney,face,state:action.startsWith('golpe-')?'attack':'guard',move,moveKey:key,sf:10,y:0,vy:0,vx:0,crouchBlock:!move,res:{}};
  const before=JSON.stringify(f),draws=[];
  const c={save(){},restore(){},translate(){},rotate(){},scale(){},drawImage(...args){draws.push(args);}};
  assert.equal(drawSprite(c,f,10),true);assert.ok(draws.length);
  assert.equal(draws[0][0].url,'legacy/'+action.replace(/-turbo$/,''));
  assert.equal(draws[0][7],draws[0][8]);assert.equal(JSON.stringify(f),before);
  assert.equal(HERO_ART_ACTIONS.dney[action],undefined);
 }
});

test('reimport cannot reactivate a visually rejected pose or discard unrelated native sides',()=>{
 const source={dney:{'defesa-agachado':{right:{pack:'bad'}},parado:{left:{pack:'good'}}},majis:{parado:{right:{pack:'good-majis'}}}};
 const before=JSON.stringify(source),result=applyHeroArtReview(source);
 assert.equal(result.dney['defesa-agachado'],undefined);assert.equal(result.dney.parado.left.pack,'good');
 assert.equal(result.majis.parado.right.pack,'good-majis');assert.equal(JSON.stringify(source),before);
});

test('Mdep low block stays grounded through arbitrarily long blockstun',()=>{
 for(const sf of [0,1,6,12,50,120])for(const stun of [1,6,30]){
  const f={ch:ALL.mdep,state:'blockstun',sf,stun,y:0,crouchBlock:true},before=JSON.stringify(f);
  assert.equal(Math.floor(spriteProgress(f,{p:0})*10),4);assert.equal(JSON.stringify(f),before);
 }
 assert.ok(spriteProgress({ch:ALL.mdep,state:'blockstun',sf:20,stun:1,y:100,crouchBlock:true},{p:0})>.5);
});

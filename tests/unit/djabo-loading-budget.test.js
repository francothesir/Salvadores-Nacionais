import test from 'node:test';
import assert from 'node:assert/strict';
import djabo,{demon} from '../../src/data/characters/djabo.js';
import {spriteOptions} from '../../src/render/sprite-profiles.js';
import {registerSprites,prepareSprites,decodedSpriteNames,hasSpriteStrip,drawSprite,spritePresentationStatus,spriteSetId} from '../../src/render/sprites.js';
import {beginDjaboTransform} from '../../src/render/djabo-timing.js';
import {createMatch} from '../../src/core/match.js';
import {HEROES} from '../../src/data/characters/index.js';

const bodyPacks=['djabo-politico','djabo-politico-esquerda','djabo-demonio','djabo-demonio-esquerda'];
test('Djabo prepares a finite entry set, reuses running/idle/hurt HD, and has both native transformation facings ready',async t=>{
 const previous={Image:globalThis.Image,fetch:globalThis.fetch},requests=[],fetches=[];
 globalThis.fetch=async url=>{fetches.push(url);return{ok:true,arrayBuffer:async()=>new ArrayBuffer(0)};};
 globalThis.Image=class {
  set src(url){if(!url)return;this.url=url;requests.push(url);this.naturalHeight=url.startsWith('poster:')?128:768;this.naturalWidth=this.naturalHeight*12;queueMicrotask(()=>this.onload?.());}
 };
 t.after(async()=>{await prepareSprites([]);Object.assign(globalThis,previous);});
 const names=['parado','correr','andar','defesa-em-pe','dano-alto','transformacao','golpe-SA3'];
 for(const id of bodyPacks){
  const options=spriteOptions(id,[djabo]);
  await registerSprites(id,Object.fromEntries(names.map(n=>[n,`body:${id}/${n}`])),{...options,posters:Object.fromEntries(names.map(n=>[n,`poster:${id}/${n}`]))});
 }
 await prepareSprites(bodyPacks);
 assert.deepEqual(fetches,[],'entry does not prefetch hundreds of unused compressed strips');
 assert.equal(requests.filter(x=>x.startsWith('body:')).length,8,'two native entries for each form/facing');
 assert.ok(!requests.some(x=>x.endsWith('/golpe-SA3')),'unused moves and their posters stay demand-loaded');
 for(const id of bodyPacks)assert.equal(decodedSpriteNames(id).length,2);
 const st=createMatch({chars:[HEROES[7],djabo]}),f=st.f[1];
 const c={save(){},restore(){},translate(){},scale(){},drawImage(image){this.last=image.url;}};
 for(const face of [-1,1]){
  Object.assign(f,{ch:djabo,face});
  const id=spriteSetId(f);
  for(const name of ['parado','correr','dano-alto']){hasSpriteStrip(id,name);for(let n=0;n<15;n++)await Promise.resolve();}
  const count=requests.length;
  for(const state of ['idle','dash','hitstun','idle','dash','hitstun','idle']){
   Object.assign(f,{state,sf:4,vx:state==='dash'?12:0});
   assert.equal(drawSprite(c,f,4),true);
   const drawn=spritePresentationStatus(f);
   assert.equal(drawn.preview,false);assert.equal(drawn.cell,768);
   assert.equal(drawn.action,state==='dash'?'correr':state==='hitstun'?'dano-alto':'parado');
  }
  assert.equal(requests.length,count,'alternating these three common actions does not decode them again');
  Object.assign(f,{ch:demon,state:'frozen',sf:0,stun:100});beginDjaboTransform(f);
  assert.equal(drawSprite(c,f,0),true);
  assert.equal(spritePresentationStatus(f).pack,spriteSetId(f));
  assert.equal(spritePresentationStatus(f).action,'transformacao');
  assert.equal(spritePresentationStatus(f).preview,false);
  Object.assign(f,{ch:djabo,state:'idle',sf:0});
  assert.equal(drawSprite(c,f,0),true);
  assert.equal(spritePresentationStatus(f).pack,spriteSetId(f),'round restart shows the politician again');
 }
 const id=bodyPacks[0];assert.equal(hasSpriteStrip(id,'golpe-SA3'),false);
 for(let n=0;n<15;n++)await Promise.resolve();
 assert.equal(hasSpriteStrip(id,'golpe-SA3'),true,'an unprepared move still loads on demand');
 assert.ok(decodedSpriteNames(bodyPacks[0]).length+decodedSpriteNames(bodyPacks[1]).length<=4,'both directions obey one four-atlas budget for the form');
});

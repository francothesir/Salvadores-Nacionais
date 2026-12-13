import test from 'node:test';
import assert from 'node:assert/strict';
import mdep from '../../src/data/characters/mdep.js';
import belga from '../../src/data/characters/belga.js';
import {FIGHTER_EXCLUSIVE_ART} from '../../src/data/fighter-exclusive-art.js';
import {registerSprites,prepareSprites,drawSprite,spritePresentationStatus,spritePacksFor,recolorAlt} from '../../src/render/sprites.js';

function fixture(t,frames=10){
 const prior={Image:globalThis.Image,fetch:globalThis.fetch};t.after(async()=>{await prepareSprites([]);Object.assign(globalThis,prior);});
 const pending=[];
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
 globalThis.Image=class{
  set src(url){this.url=url;this.naturalHeight=url.includes('preview')?128:768;this.naturalWidth=this.naturalHeight*frames;if(url.includes('delayed'))pending.push(this);else queueMicrotask(()=>this.onload());}
 };
 return{pending,finish(){pending.splice(0).forEach(i=>i.onload());}};
}
const opts={lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,warmAll:false,warmRest:false,maxDecoded:1,pinIdle:false};
const context=()=>({drawn:[],save(){},restore(){},translate(){},scale(){},drawImage(...a){this.drawn.push(a);}});

test('a cold jump paints the actual jump clip immediately and advances it while the native strip waits',async t=>{
 const images=fixture(t),id='18points-preview-jump';
 await registerSprites(id,{parado:'idle-full',pulo:'jump-delayed'}, {...opts,frames:10,posters:{parado:'idle-preview',pulo:'jump-preview'}});
 await prepareSprites([id],['parado']);
 const f={ch:{...mdep,id},state:'idle',sf:0,x:1000,y:0,vy:0,face:1};const c=context();drawSprite(c,f,0);
 f.state='air';f.y=200;f.sf=2;f.vy=18;const before={...f};drawSprite(c,f,2);
 assert.deepEqual(f,before,'rendering must not mutate fighter');
 assert.equal(c.drawn.at(-1)[0].url,'jump-preview','never the previous idle image');
 const early=spritePresentationStatus(f);assert.equal(early.action,'pulo');assert.equal(early.preview,true);
 f.sf=12;f.vy=-18;drawSprite(c,f,12);
 assert.ok(spritePresentationStatus(f).index>early.index,'ascent and descent use different real cells even with stalled native image');
 assert.equal(images.pending.length,1,'deduplicated native request');
 images.finish();await Promise.resolve();drawSprite(c,f,13);
 const hot=spritePresentationStatus(f);assert.equal(hot.preview,false);assert.equal(hot.action,'pulo');assert.equal(hot.index,7,'same physics-based drawing after resolution upgrade');
 assert.equal(c.drawn.at(-1)[3],768);
});

test('exclusive art outranks the old alias and uses its own six-cell timeline',async t=>{
 const images=fixture(t,6),id='18points-exclusive-test',pack=id+'-exclusive';
 FIGHTER_EXCLUSIVE_ART[id]={'golpe-6H':{pack,strip:'golpe-6H',frames:6,runtimeScale:.8,timeline:{sfToDrawing:[0,0,1,2,3,4,5]}}};
 t.after(()=>delete FIGHTER_EXCLUSIVE_ART[id]);
 await registerSprites(id,{parado:'idle-full','golpe-blindado':'borrowed-full'},{...opts,frames:6});
 await registerSprites(pack,{'golpe-6H':'exclusive-delayed'},{...opts,frames:6,posters:{'golpe-6H':'exclusive-preview'}});
 await prepareSprites([id,pack],['parado']);
 const f={ch:{...mdep,id,spriteAlias:{'golpe-6H':'golpe-blindado'}},state:'attack',move:mdep.moves['6H'],moveKey:'6H',sf:4,y:0,face:-1};
 const c=context();drawSprite(c,f,4);const shown=spritePresentationStatus(f);
 assert.equal(shown.pack,pack);assert.equal(shown.index,3);assert.equal(shown.cell,128);assert.equal(shown.preview,true);
 assert.equal(c.drawn.at(-1)[1],3*128);assert.equal(c.drawn.at(-1)[7],768*.8);
 assert.ok(spritePacksFor(f.ch).includes(pack));
 images.finish();await Promise.resolve();drawSprite(c,f,5);assert.equal(spritePresentationStatus(f).preview,false);
});

test('exclusive costume colors match the same hero instead of a generic fallback palette',()=>{
 const swatch=new Uint8ClampedArray([180,180,180,255,150,90,60,255,200,40,50,255]);
 for(const id of ['belga','mdep'])assert.deepEqual(recolorAlt(swatch.slice(),id+'-exclusive-20261212'),recolorAlt(swatch.slice(),id));
});

test('all delivered exclusive actions draw the declared contact cells in the real hit windows',async t=>{
 fixture(t,6);
 let actions=0;
 for(const ch of [mdep,belga])for(const [action,item] of Object.entries(FIGHTER_EXCLUSIVE_ART[ch.id]||{})){
  const key=action.slice(6),move=ch.moves[key];
  assert.equal(item.frames,6);assert.ok(move,'exclusive key must be a real move');
  const strip=item.strip||action;
  await registerSprites(item.pack,{[strip]:item.pack+'-'+strip+'-delayed'},{...opts,frames:6,posters:{[strip]:item.pack+'-'+strip+'-preview'}});
  await prepareSprites([item.pack],[]);
  const f={ch,state:'attack',move,moveKey:key,sf:0,y:0,face:1};const c=context();
  for(let sf=0;sf<move.total;sf++){
   f.sf=sf;drawSprite(c,f,sf);const shown=spritePresentationStatus(f);
   assert.equal(shown.pack,item.pack);assert.equal(shown.index,item.timeline.sfToDrawing[sf],ch.id+' '+key+' SF'+sf);
  }
  for(let i=0;i<move.hits.length;i++)for(let sf=move.hits[i].from;sf<=move.hits[i].to;sf++){
   if(item.contactDrawings)assert.equal(item.timeline.sfToDrawing[sf],item.contactDrawings[i]??item.contactDrawings[0]);
  }
  actions++;
 }
 assert.equal(actions,7,'all seven gaps must have real delivered art metadata');
});

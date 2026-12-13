import test from 'node:test';
import assert from 'node:assert/strict';
import {registerSprites,prepareSprites,hasSpriteStrip,decodedSpriteNames,drawSprite} from '../../src/render/sprites.js';

import franco from '../../src/data/characters/franco.js';

test('an out-of-order native completion keeps its freshly decoded strip instead of immediately evicting itself',async t=>{
 const previous={Image:globalThis.Image,fetch:globalThis.fetch},images=new Map();
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
 t.after(async()=>{await prepareSprites([]);Object.assign(globalThis,previous);});
 globalThis.Image=class{naturalWidth=9216;naturalHeight=768;set src(url){if(url)images.set(url,this);}};
 const id='completion-recency';
 await registerSprites(id,{agachar:'slow-demand',andar:'fast-warm'}, {lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,maxDecoded:1,pinIdle:false});
 assert.equal(hasSpriteStrip(id,'agachar'),false);const warming=prepareSprites([id],['andar']);
 images.get('fast-warm').onload();await warming;assert.deepEqual(decodedSpriteNames(id),['andar']);
 images.get('slow-demand').onload();await Promise.resolve();assert.deepEqual(decodedSpriteNames(id),['agachar'],'the just-completed source must remain drawable; an older cached strip is evicted instead');
});

test('late optional warm jobs cannot repeatedly evict the actively demanded native body under a one-strip budget',async t=>{
 const previous={Image:globalThis.Image,fetch:globalThis.fetch},images=new Map();
 t.after(async()=>{await prepareSprites([]);Object.assign(globalThis,previous);});
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
 globalThis.Image=class{naturalWidth=9216;naturalHeight=768;set src(url){if(url)images.set(url,this);}};
 const id='active-before-warm';await registerSprites(id,{agachar:'body',andar:'warm-walk',correr:'warm-run'},{lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,maxDecoded:1,pinIdle:false});
 hasSpriteStrip(id,'agachar');images.get('body').onload();await Promise.resolve();assert.equal(hasSpriteStrip(id,'agachar'),true);
 const warming=prepareSprites([id],['andar','correr']);
 for(const url of ['warm-walk','warm-run']){images.get(url).onload();await Promise.resolve();assert.deepEqual(decodedSpriteNames(id),['agachar']);assert.equal(hasSpriteStrip(id,'agachar'),true);}
 await warming;assert.deepEqual(decodedSpriteNames(id),['agachar']);
});
test('two active facing bodies share a finite group budget while late warmup is discarded',async t=>{
 const previous={Image:globalThis.Image,fetch:globalThis.fetch},images=new Map();
 t.after(async()=>{await prepareSprites([]);Object.assign(globalThis,previous);});
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
 globalThis.Image=class{naturalWidth=9216;naturalHeight=768;set src(url){if(url)images.set(url,this);}};
 const opts={lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,maxDecoded:2,pinIdle:false,cacheGroup:'two-active-faces'};
 await registerSprites('active-right',{agachar:'right-body',andar:'right-warm'},opts);await registerSprites('active-left',{agachar:'left-body'},opts);
 hasSpriteStrip('active-right','agachar');hasSpriteStrip('active-left','agachar');images.get('right-body').onload();images.get('left-body').onload();await Promise.resolve();
 const warming=prepareSprites(['active-right','active-left'],['andar']);images.get('right-warm').onload();await warming;
 assert.deepEqual(decodedSpriteNames('active-right'),['agachar']);assert.deepEqual(decodedSpriteNames('active-left'),['agachar']);
 assert.equal(decodedSpriteNames('active-right').length+decodedSpriteNames('active-left').length,2,'same finite group budget');
});

test('temporary idle fallback does not evict a cold demanded action as soon as it finishes',async t=>{
 const previous={Image:globalThis.Image,fetch:globalThis.fetch},images=new Map();
 t.after(async()=>{await prepareSprites([]);Object.assign(globalThis,previous);});
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
 globalThis.Image=class{naturalWidth=9216;naturalHeight=768;set src(url){if(url){this.url=url;images.set(url,this);}}};
 const id='cold-crouch-owner';await registerSprites(id,{parado:'idle',agachar:'crouch'},{lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,maxDecoded:1,pinIdle:false});
 hasSpriteStrip(id,'parado');images.get('idle').onload();await Promise.resolve();
 const f={ch:{...franco,id,spriteFacingPacks:undefined,spriteProfile:'twelve-frame'},state:'crouch',sf:0,face:1,x:1000,y:0,vx:0,vy:0};
 const context={save(){},restore(){},translate(){},scale(){},drawImage(image){this.last=image;}};
 drawSprite(context,f,0);assert.equal(context.last.url,'idle','temporary body remains visible while requested pose waits');
 images.get('crouch').onload();await Promise.resolve();assert.deepEqual(decodedSpriteNames(id),['agachar']);
 drawSprite(context,f,0);assert.equal(context.last.url,'crouch','native requested action reaches the canvas instead of reloading forever');
});

test('warm completion preserves the visible idle fallback while the demanded native action is still pending',async t=>{
 const previous={Image:globalThis.Image,fetch:globalThis.fetch},images=new Map();
 t.after(async()=>{await prepareSprites([]);Object.assign(globalThis,previous);});
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
 globalThis.Image=class{naturalWidth=9216;naturalHeight=768;set src(url){if(url){this.url=url;images.set(url,this);}}};
 const id='pending-demand-visible-fallback';await registerSprites(id,{parado:'visible-idle',agachar:'pending-crouch',andar:'optional-walk'},{lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,maxDecoded:1,pinIdle:false});
 hasSpriteStrip(id,'parado');images.get('visible-idle').onload();await Promise.resolve();
 const f={ch:{...franco,id,spriteFacingPacks:undefined,spriteProfile:'twelve-frame'},state:'idle',sf:0,face:1,x:1000,y:0,vx:0,vy:0};
 const context={save(){},restore(){},translate(){},scale(){},drawImage(image){this.last=image;}};
 drawSprite(context,f,0);f.state='crouch';drawSprite(context,f,0);assert.equal(context.last.url,'visible-idle');
 const warming=prepareSprites([id],['andar']);images.get('optional-walk').onload();await warming;
 assert.deepEqual(decodedSpriteNames(id),['parado'],'the only currently drawable fallback cannot be evicted by optional work');
 assert.equal(drawSprite(context,f,0),true);assert.equal(context.last.url,'visible-idle');
 images.get('pending-crouch').onload();await Promise.resolve();assert.deepEqual(decodedSpriteNames(id),['agachar']);drawSprite(context,f,0);assert.equal(context.last.url,'pending-crouch');
});

test('the real four-strip native budget keeps the demanded body when four optional completions arrive before the next render',async t=>{
 const previous={Image:globalThis.Image,fetch:globalThis.fetch},images=new Map();
 t.after(async()=>{await prepareSprites([]);Object.assign(globalThis,previous);});
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
 globalThis.Image=class{naturalWidth=9216;naturalHeight=768;set src(url){if(url)images.set(url,this);}};
 const id='native-budget-four',names=['andar','correr','pulo','recuo'];
 await registerSprites(id,{agachar:'active-body',...Object.fromEntries(names.map(n=>[n,'optional-'+n]))},{lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,maxDecoded:4,pinIdle:false});
 hasSpriteStrip(id,'agachar');images.get('active-body').onload();for(let i=0;i<10;i++)await Promise.resolve();assert.equal(hasSpriteStrip(id,'agachar'),true);
 const warming=prepareSprites([id],names);
 for(const name of names)images.get('optional-'+name).onload();await warming;
 assert.ok(decodedSpriteNames(id).includes('agachar'),'a burst of optional completions cannot evict the body demanded by the waiting/render loop');
 assert.equal(decodedSpriteNames(id).length,4,'native group budget remains four strips');
});

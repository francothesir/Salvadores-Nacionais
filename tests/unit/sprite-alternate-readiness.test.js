import test from 'node:test';
import assert from 'node:assert/strict';
import {registerSprites,prepareSprites,prepareAlternatePreviews,drawSprite,spritePresentationStatus} from '../../src/render/sprites.js';
import {disableSpriteWorker,resetSpriteWorker,spriteWorkerStatus} from '../../src/render/sprite-worker.js';
import chapuh from '../../src/data/characters/chapuh.js';

const flush=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
const options=posters=>({lazy:true,trueAlpha:true,material:false,frames:12,cellSize:768,preload:[],prefetch:false,pinIdle:false,warmRest:false,posters});
function install(t){
  const keys=['Image','ImageBitmap','Worker','OffscreenCanvas','createImageBitmap','document','fetch'];
  const prior=Object.fromEntries(keys.map(key=>[key,globalThis[key]])),workers=[];
  globalThis.ImageBitmap=class{constructor(w=1536,h=128){this.width=w;this.height=h;this.closed=false;}close(){this.closed=true;this.width=this.height=0;}};
  globalThis.Worker=class{
    messages=[];completed=new Set();constructor(){workers.push(this);}
    postMessage(message){this.messages.push(message);}terminate(){}
    complete(index){const message=this.messages[index];assert.ok(message);assert.equal(this.completed.has(index),false);this.completed.add(index);const bitmap=new ImageBitmap();this.onmessage({data:{id:message.id,bitmap,w:bitmap.width,h:bitmap.height}});return bitmap;}
  };
  globalThis.Image=class{constructor(){throw Error('native intentionally unavailable; use exact preview');}};
  globalThis.OffscreenCanvas=class{};globalThis.createImageBitmap=()=>{};
  globalThis.document={baseURI:'https://qa.test/',createElement(){throw Error('healthy worker must not touch main canvas');}};
  globalThis.fetch=async url=>String(url).includes('__first-')?{ok:true,blob:async()=>new Blob(['preview']),arrayBuffer:async()=>new ArrayBuffer(0)}:{ok:false,status:404};
  resetSpriteWorker();
  t.after(async()=>{await prepareSprites([]);await flush();disableSpriteWorker();resetSpriteWorker();Object.assign(globalThis,prior);});
  return {workers,async posters(ids){const task=prepareSprites(ids,[]);await flush();const worker=workers[0];let guard=0;while(spriteWorkerStatus().pending||spriteWorkerStatus().queued){assert.ok(guard++<100);const next=worker.messages.findIndex((m,i)=>!worker.completed.has(i));assert.ok(next>=0);worker.complete(next);await flush();}await task;return worker;}};
}
const fighter=(id,alt=true)=>({ch:{...chapuh,id,spriteFacingPacks:undefined},state:'idle',sf:0,face:-1,alt,x:0,y:0,vx:0,vy:0});
const context=()=>({drawn:[],save(){},restore(){},translate(){},scale(){},drawImage(...args){this.drawn.push(args);}});

test('a prepared legacy alternate draws the first pose while optional HD palette is pending',async t=>{
  const qa=install(t),legacy='chapuh',hd='chapuh-hd12-esquerda';
  await registerSprites(legacy,{parado:'legacy-body.webp'},options({parado:'__first-legacy.webp'}));
  await registerSprites(hd,{parado:'hd-body.webp'},options({parado:'__first-hd.webp'}));
  const worker=await qa.posters([legacy,hd]);
  const preparing=prepareAlternatePreviews([legacy]);await flush();
  const legacyIndex=worker.messages.findIndex(m=>m.alt&&m.url.endsWith('__first-legacy.webp'));
  const legacyPalette=worker.complete(legacyIndex);assert.equal(await preparing,true);
  assert.equal(await prepareAlternatePreviews([legacy,hd]),true);await flush();
  const f=fighter('chapuh'),c=context();
  assert.equal(drawSprite(c,f,0),true);assert.equal(c.drawn.at(-1)[0],legacyPalette);
  assert.equal(spritePresentationStatus(f).pack,legacy);
  const hdIndex=worker.messages.findIndex(m=>m.alt&&m.url.endsWith('__first-hd.webp'));
  assert.ok(hdIndex>=0,'candidate palette is requested even though its episode stays legacy');
  const hdPalette=worker.complete(hdIndex);await flush();
  f.sf=1_000_000;assert.equal(drawSprite(c,f,f.sf),true);
  assert.equal(c.drawn.at(-1)[0],hdPalette);assert.equal(spritePresentationStatus(f).pack,hd);
});

test('a failed optional source cannot block an already prepared legacy alternate',async t=>{
  const qa=install(t),id='qa-ready-legacy',missing='qa-missing-hd';
  await registerSprites(id,{parado:'legacy2-body.webp'},options({parado:'__first-legacy2.webp'}));
  await registerSprites(missing,{parado:'missing-body.webp'},options({}));
  const worker=await qa.posters([id,missing]);
  const task=prepareAlternatePreviews([id,missing]);await flush();
  worker.complete(worker.messages.findIndex(m=>m.alt));await flush();
  assert.equal(await task,true);
});

test('preview LRU retains P2 displayed action while pending palettes and P1 normal draws advance',async t=>{
  const qa=install(t),id='qa-visible-preview';
  const names=['parado','andar','agachar','golpe-5L','golpe-5M'];
  await registerSprites(id,Object.fromEntries(names.map(n=>[n,n+'-body.webp'])),options(Object.fromEntries(names.map(n=>[n,'__first-'+n+'.webp']))));
  const worker=await qa.posters([id]);
  const initial=prepareAlternatePreviews([id]);await flush();worker.complete(worker.messages.findIndex(m=>m.alt));assert.equal(await initial,true);
  const f=fighter(id),c=context();assert.equal(drawSprite(c,f,0),true);
  f.ch.spriteAlias={parado:'andar'};assert.equal(drawSprite(c,f,1),true);await flush();
  const walking=worker.complete(worker.messages.findIndex((m,i)=>m.alt&&!worker.completed.has(i)));await flush();
  assert.equal(drawSprite(c,f,2),true);assert.equal(c.drawn.at(-1)[0],walking);
  for(const name of ['agachar','golpe-5L','golpe-5M']){
    f.ch.spriteAlias={parado:name};assert.equal(drawSprite(c,f,3),true);await flush();
    const p1=fighter(id,false);assert.equal(drawSprite(context(),p1,3),true);
  }
  assert.equal(walking.closed,false,'normal P1 must not replace ownership of P2 preview');
  assert.equal(c.drawn.at(-1)[0],walking,'pending pose still draws the actual last frame');
});

test('prepared authored candidates remain bounded even when every episode keeps its legacy source',async t=>{
  const qa=install(t),legacy='chapuh',hd='chapuh-hd12-esquerda';
  const keys=['5L','5M','5H','2L','2M','2H'],names=keys.map(key=>'golpe-'+key);
  await registerSprites(legacy,Object.fromEntries(['parado',...names].map(n=>[n,'legacy-'+n+'-body.webp'])),options(Object.fromEntries(['parado',...names].map(n=>[n,'__first-legacy-bound-'+n+'.webp']))));
  await registerSprites(hd,Object.fromEntries(names.map(n=>[n,n+'-body.webp'])),options(Object.fromEntries(names.map(n=>[n,'__first-bound-'+n+'.webp']))));
  const worker=await qa.posters([legacy,hd]);
  const initial=prepareAlternatePreviews([legacy]);await flush();
  worker.complete(worker.messages.findIndex(m=>m.alt));assert.equal(await initial,true);
  const f=fighter('chapuh'),c=context(),palettes=[];
  assert.equal(drawSprite(c,f,0),true);
  for(const key of keys){
    f.state='attack';f.move=chapuh.moves[key];f.moveKey=key;f.sf=0;
    assert.equal(drawSprite(c,f,0),true);await flush();
    let completed=0;
    while(spriteWorkerStatus().pending||spriteWorkerStatus().queued){
      const next=worker.messages.findIndex((m,i)=>m.alt&&!worker.completed.has(i));
      assert.ok(next>=0,'unready candidate starts preparing its exact palette');
      const message=worker.messages[next],bitmap=worker.complete(next);completed++;
      if(message.url.includes('__first-bound-golpe-'))palettes.push(bitmap);
      await flush();
    }
    assert.ok(completed>0);
    f.sf=1;assert.equal(drawSprite(c,f,1),true);
    assert.equal(spritePresentationStatus(f).pack,legacy,'episode remains on the available legacy source');
  }
  assert.ok(palettes.filter(p=>!p.closed).length<=4,'candidates not actually drawn must also obey the preview cache budget');
});

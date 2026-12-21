import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import mdep from '../../src/data/characters/mdep.js';
import { FIGHTER_EXCLUSIVE_ART } from '../../src/data/fighter-exclusive-art.js';
import { STATE_ANIMS } from '../../src/render/anim.js';
import { spriteProgress } from '../../src/render/sprite-timing.js';
import { drawSprite, drawSpriteEffect, registerSprites } from '../../src/render/sprites.js';
const dir=new URL('../../production/sprites/source/mdep-v3/strips/',import.meta.url);
const gameDir=new URL('../../production/sprites/final/mdep/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('../../production/sprites/source/mdep-v3/manifest.json',import.meta.url)));

test('MDEP supplies the complete contract with ten source drawings and twelve runtime locomotion cells at 768px',async()=>{
  // The original ten-frame kit is intact; three new actions live in a separate native pack.
  const pending=mdep.spritePending||[];
  const exclusive=FIGHTER_EXCLUSIVE_ART.mdep;
  const expected=[...Object.keys(STATE_ANIMS),...Object.keys(mdep.moves).map(k=>'golpe-'+k)].filter(n=>!pending.includes(n)&&!exclusive[n]);
  assert.equal(expected.length,41);
  assert.deepEqual(pending,[]);
  assert.deepEqual(Object.keys(exclusive).sort(),['golpe-4H','golpe-4M','golpe-6H']);
  assert.equal(manifest.inventory.length,49);
  assert.deepEqual(manifest.pending,[]);
  assert.deepEqual(manifest.missingMovements,[]);
  assert.deepEqual(manifest.contract.foot,[384,700]);
  assert.deepEqual(Object.keys(mdep.spriteAlias||{}).sort(),[...pending].sort());
  for(const n of pending)assert.ok(manifest.inventory.some(a=>a.name===mdep.spriteAlias[n]),n);
  const files=readdirSync(dir);
  assert.equal(files.filter(p=>p.endsWith('.png')).length,49);
  const gameFiles=readdirSync(gameDir);
  assert.equal(gameFiles.filter(p=>p.endsWith('.webp')&&!p.startsWith('__first-')).length,49,'one native WebP per master strip; __first- atlases are separately tested loading previews');
  assert.equal(gameFiles.filter(p=>p.endsWith('.png')).length,0,'PNG masters stay out of the game folder');
  for(const name of expected)assert.ok(manifest.inventory.some(a=>a.name===name),name);
  for(const [name,a]of Object.entries(exclusive)){
    const webp=await sharp(new URL(`../../production/sprites/final/${a.pack}/${a.strip}.webp`,import.meta.url).pathname).metadata();
    assert.deepEqual([webp.format,webp.width,webp.height,webp.hasAlpha],['webp',4608,768,true],name);
    assert.equal(a.frames,6);assert.equal(a.timeline.nativeDrawingCount,6);
  }
  for(const a of manifest.inventory){
    const data=readFileSync(new URL(a.name+'.png',dir));
    assert.equal(data.readUInt32BE(16),7680,a.name);
    assert.equal(data.readUInt32BE(20),768,a.name);
    assert.equal(data[25],6,'PNG must retain RGBA: '+a.name);
    assert.equal(createHash('sha256').update(data).digest('hex'),a.stripSha256,a.name);
    const webp=await sharp(new URL(a.name+'.webp',gameDir).pathname).metadata();
    const frames = ['andar','andar-tras','correr','recuo'].includes(a.name) ? 12 : 10;
    assert.deepEqual([webp.format,webp.width,webp.height,webp.hasAlpha],['webp',frames*768,768,true],a.name);
    assert.equal(a.frames.length,10,a.name);
    assert.equal(new Set(a.frames.map(f=>f.sha256)).size,10,a.name);
    for(const frame of a.frames){
      assert.deepEqual(frame.canvas,[768,768]);
      assert.equal(frame.alphaRange[0],0);
      assert.ok(frame.alphaRange[1]>0);
      assert.equal(frame.touchesSourceBoundary,false);
      assert.equal(frame.upscaled,false);
    }
  }
  const short=manifest.inventory.find(a=>a.name==='golpe-SA1');
  const long=manifest.inventory.find(a=>a.name==='golpe-SA3');
  assert.equal(short.stripSha256,long.stripSha256,'the compatible rifle core is shared explicitly');
  assert.equal(long.compatibleSharedArtWith,'golpe-SA1');
});

test('the real reader selects dedicated MDEP strips for every state, move and turbo',async t=>{
  const previous=globalThis.Image;t.after(()=>{globalThis.Image=previous;});
  globalThis.Image=class{
    naturalWidth=7680;naturalHeight=768;
    set src(url){this.url=url;this.naturalWidth=url.startsWith('exclusive/')?4608:7680;queueMicrotask(()=>this.onload());}
  };
  await registerSprites('mdep',Object.fromEntries(manifest.inventory.map(a=>[a.name,a.name])),{trueAlpha:true});
  await registerSprites('mdep-exclusive-20261212',Object.fromEntries(Object.entries(FIGHTER_EXCLUSIVE_ART.mdep).map(([name])=>[name,'exclusive/'+name])),{trueAlpha:true});
  let drawn=[];
  const c={save(){},restore(){},translate(){},rotate(){},drawImage(...args){drawn.push(args);}};
  function verify(f,name,clock=0){
    drawn=[];assert.equal(drawSprite(c,f,clock),true,name);
    const exclusive=FIGHTER_EXCLUSIVE_ART.mdep[name];
    assert.equal(drawn[0][0].url,exclusive?'exclusive/'+name:name,name);
    assert.equal(drawn[0][3],768);assert.equal(drawn[0][4],768);
    const size=exclusive?768*exclusive.runtimeScale:768*.85*(mdep.spriteStripScale?.mdep?.[name]||1);
    assert.equal(drawn[0][7],size);assert.equal(drawn[0][8],size);
    if(exclusive)assert.equal(drawn[0][1],exclusive.timeline.sfToDrawing[f.sf]*768,name+' contact drawing');
  }
  for(const [name,a]of Object.entries(STATE_ANIMS)){
    const f={ch:mdep,state:a.state,sf:8,stun:12,vx:name==='andar-tras'?-5:5,face:1,vy:0,y:0,comboHits:1};
    if(name==='dano-baixo'||name==='defesa-agachado')f.crouchBlock=true;
    if(name==='defesa-no-ar')f.y=160;
    verify(f,name);
  }
  for(const [key,base]of Object.entries(mdep.moves))for(const move of [base,base.turbo].filter(Boolean)){
    for(const sf of [0,move.startup,move.hits[0]?.from??move.spawn[0]?.at??move.startup+1,move.total-1]){
      const f={ch:mdep,state:'attack',moveKey:key,move,sf};
      verify(f,mdep.spriteAlias?.['golpe-'+key]||'golpe-'+key);
      assert.ok(Number.isFinite(spriteProgress(f,{p:0})));
    }
  }
  for(const a of manifest.inventory.filter(a=>a.name.startsWith('fx-')))for(let frame=0;frame<10;frame++){
    drawn=[];assert.equal(drawSpriteEffect(c,'mdep',a.name,frame/10,0,0),true);
    assert.equal(drawn[0][0].url,a.name);assert.equal(drawn[0][1],frame*768);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import franco from '../../src/data/characters/franco.js';
import {STATE_ANIMS} from '../../src/render/anim.js';
import {spriteLoadOptions} from '../../src/render/sprite-profile.js';
import {registerSprites,prepareSprites,drawEffect,decodedSpriteNames,spriteSetId} from '../../src/render/sprites.js';
const repo=new URL('../../',import.meta.url),sha=b=>createHash('sha256').update(b).digest('hex');

test('Franco runtime contains the exact approved 88 body strips and eighteen effects',async()=>{
 const audit=JSON.parse(await fs.readFile(new URL('production/sprites/manifests/franco.json',repo)));
 const names=[...Object.keys(STATE_ANIMS),...Object.entries(franco.moves).flatMap(([key,m])=>['golpe-'+key,...(m.turbo?['golpe-'+key+'-turbo']:[])])].sort();
 assert.equal(names.length,44);assert.equal(audit.inventory.length,106);assert.equal(audit.drawings,1272);
 assert.equal(audit.upscaled,false);assert.equal(audit.independentBodyFacings,true);assert.deepEqual(audit.missingMovements,[]);
 const right=new Map();
 for(const direction of ['right','left']){
  const pack=franco.spriteFacingPacks[direction],dir=new URL('production/sprites/final/'+pack+'/',repo),entries=audit.inventory.filter(e=>e.direction===direction);
  assert.deepEqual(entries.map(e=>e.action).sort(),names);
  assert.deepEqual((await fs.readdir(dir)).filter(n=>n.endsWith('.webp')&&!n.startsWith('__first-')).map(n=>n.slice(0,-5)).sort(),names);
  assert.equal(spriteSetId({ch:franco,face:direction==='right'?1:-1}),pack);
  for(const e of entries){
   const b=await fs.readFile(new URL(e.action+'.webp',dir)),m=await sharp(b).metadata(),preview=await fs.readFile(new URL('__first-'+e.action+'.webp',dir)),p=await sharp(preview).metadata();
   assert.equal(sha(b),e.webpSha256,e.action);
   // The approved native first drawing is unchanged. __first- now contains a
   // complete bounded animation preview, not the previous 768px static poster.
   const approvedFirst=await sharp(b).extract({left:0,top:0,width:768,height:768}).webp({lossless:true,effort:5}).toBuffer();
   assert.equal(sha(approvedFirst),e.firstSha256,e.action+' approved first drawing');
   const expectedPreview=await sharp(b).resize(128*12,128,{kernel:'lanczos3'}).webp({quality:90,alphaQuality:100,effort:3}).toBuffer();
   assert.equal(sha(preview),sha(expectedPreview),e.action+' complete preview derived from approved pixels');
   assert.equal(m.width,9216);assert.equal(m.height,768);assert.ok(m.hasAlpha);assert.equal(p.width,128*12);assert.equal(p.height,128);assert.ok(p.hasAlpha);
   assert.deepEqual(e.foot,[384,700]);assert.equal(e.frames,12);assert.equal(new Set(e.frameSha256).size,12);
   assert.equal(e.status,'approved');assert.ok(e.visualReview.reviewedAt);
   for(const d of e.drawings){assert.equal(d.scale,.86);assert.equal(d.source.clipped,false);assert.ok(d.placement[0]>=0&&d.placement[1]>=0&&d.placement[0]+d.placement[2]<=768&&d.placement[1]+d.placement[3]<=768);if(e.action==='parado')assert.ok(d.placement[3]>=500);}
   if(direction==='right')right.set(e.action,e.frameSha256);else assert.notDeepEqual(e.frameSha256,right.get(e.action),'own left drawings: '+e.action);
  }
 }
 const effects=audit.inventory.filter(e=>e.kind==='effect');assert.equal(effects.length,18);
 for(const e of effects){const b=await fs.readFile(new URL('production/sprites/final/fx-franco/'+e.action+'.webp',repo)),m=await sharp(b).metadata();assert.equal(sha(b),e.webpSha256);assert.equal(m.width,9216);assert.equal(m.height,768);assert.ok(m.hasAlpha);assert.equal(new Set(e.frameSha256).size,12);assert.ok(e.drawings.every(d=>d.edgePixels===0&&d.nativeCell.every(n=>n<=768)));}
});

test('Franco registration bounds decoded body/FX memory and does not await the whole delivery',()=>{
 for(const id of ['franco','franco-esquerda']){const o=spriteLoadOptions(id);assert.equal(o.frames,12);assert.equal(o.cellSize,768);assert.equal(o.maxDecoded,3);assert.equal(o.warmAll,false);assert.equal(o.trueAlpha,true);assert.equal(o.material,false);}
 assert.equal(spriteLoadOptions('fx-franco').frames,12);assert.equal(spriteLoadOptions('fx-franco').maxDecoded,4);assert.equal(franco.spriteScale,.768);
});

test('Franco super retains four simultaneous decoded layers',async t=>{
 const previous={Image:globalThis.Image,fetch:globalThis.fetch};t.after(()=>Object.assign(globalThis,previous));
 globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
 globalThis.Image=class{set src(url){this.url=url;this.naturalWidth=this.width=9216;this.naturalHeight=this.height=768;queueMicrotask(()=>this.onload());}};
 const names=['quadro-obra-prima','quadro-succao','adversario-sugado','tinta-impacto'];
 await registerSprites('fx-franco',Object.fromEntries(names.map(n=>[n,'test:'+n])),spriteLoadOptions('fx-franco'));
 await prepareSprites(['fx-franco'],names);
 const calls=[],c={drawImage(...args){calls.push(args);}};
 for(const name of names)assert.equal(drawEffect(c,'franco',name,.4,0,0,768),true,name);
 assert.equal(calls.length,4);assert.equal(decodedSpriteNames('fx-franco').length,4);assert.ok(calls.every(a=>a[1]===4*768));
});

test('Franco portrait and icon agree with the UI manifest after replacement',async()=>{
 const m=JSON.parse(await fs.readFile(new URL('production/ui/comic-v1/manifest.json',repo)));
 for(const id of ['portrait-franco','icon-franco']){const e=m.assets[id],b=await fs.readFile(new URL('production/ui/comic-v1/'+e.path,repo));assert.equal(sha(b),e.sha256);assert.equal(b.length,e.bytes);}
});

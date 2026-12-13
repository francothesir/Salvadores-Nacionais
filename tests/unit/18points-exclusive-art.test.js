import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { FIGHTER_EXCLUSIVE_ART } from '../../src/data/fighter-exclusive-art.js';
import { HEROES } from '../../src/data/characters/index.js';

const fingerprints={
 'mdep/golpe-6H':[829932,'20360051d658598169c1b7dd20480fb4115c64f24103c0657289cc3f17b0fa47'],
 'mdep/golpe-4H':[816978,'7a85e87daad468d726376fa744833108a715454dec0c76f8e703224836b4abf4'],
 'mdep/golpe-4M':[924016,'bb325ced74938f39d0eef214a1548f9558bb5bcc6c92a22f37dfa5bb2ea51b46'],
 'belga/golpe-6H':[1202548,'94cdfd21ae12746994b1b7a89bf4cb689c5b46e2bb70a1873ed72ef02d5ed9a2'],
 'belga/golpe-4H':[1078264,'48da466c61e25d9c0dc1b9bdf5523bd29c23ceb69d8a7084aed0d1aba71464c0'],
 'belga/golpe-5LL':[1139798,'59bb4ca333c3e5b356c9b1ba20257bc754e05f8fe6deb7b881c91a657c8bd645'],
 'belga/golpe-5LLL':[1058506,'3fcae6f9ffd325315a003c379fdace792f20a0fbb929c63d9cccf5a16e2e596c']
};

// Added for the native recovery QA. This is not claimed to be a byte-for-byte
// reconstruction of an earlier Dropbox test file.
test('seven exclusive actions retain all real contact windows and six native drawings',()=>{
 const expected={mdep:['golpe-4H','golpe-4M','golpe-6H'],belga:['golpe-4H','golpe-5LL','golpe-5LLL','golpe-6H']};
 for(const [id,names]of Object.entries(expected)){
  assert.deepEqual(Object.keys(FIGHTER_EXCLUSIVE_ART[id]).sort(),names);
  const ch=HEROES.find(c=>c.id===id);
  assert.deepEqual(ch.spritePending,[]);assert.deepEqual(ch.spriteAlias,{});
  for(const name of names){
   const art=FIGHTER_EXCLUSIVE_ART[id][name],move=ch.moves[name.slice(6)];
   assert.equal(art.pack,id+'-exclusive-20261212');assert.equal(art.strip,name);assert.equal(art.frames,6);assert.equal(art.cellSize,768);
   assert.equal(art.timeline.nativeDrawingCount,6);assert.equal(art.timeline.interpolatedDrawings,0);
   assert.equal(art.timeline.sfToDrawing.length,move.total+1);assert.ok(art.runtimeScale>0&&art.runtimeScale<1);
   assert.deepEqual(new Set(art.timeline.sfToDrawing),new Set([0,1,2,3,4,5]));
   move.hits.forEach((hit,i)=>{for(let sf=hit.from;sf<=hit.to;sf++)assert.equal(art.timeline.sfToDrawing[sf],art.timeline.contactDrawings[i]??art.timeline.contactDrawings[0],`${id} ${name} SF${sf}`);});
   if(id==='mdep'&&name==='golpe-4M')assert.deepEqual(art.timeline.contactDrawings,[1,3]);
   if(id==='belga')for(let bpm=0;bpm<=4;bpm++){
    const fighter={res:{bpm}},variant=ch.mech.modifyMove(fighter,move);
    assert.equal(art.timeline.sfToDrawing[variant.total-1],5,`${name} BPM${bpm} must reach recovery`);
   }
  }
 }
});

test('recovered exclusive atlases contain 42 distinct nonempty alpha cells with planted soles',async()=>{
 // Self-contained locked output fingerprints; no temporary QA artifact is required by CI.
 assert.equal(Object.keys(fingerprints).length,7);
 let count=0;
 for(const [id,actions]of Object.entries(FIGHTER_EXCLUSIVE_ART))for(const [name,art]of Object.entries(actions)){
  const bytes=readFileSync(new URL(`../../production/sprites/final/${art.pack}/${art.strip}.webp`,import.meta.url)),meta=await sharp(bytes).metadata();
  assert.deepEqual([meta.width,meta.height,meta.hasAlpha],[4608,768,true],name);
  const [length,sha256]=fingerprints[id+'/'+name];
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256);assert.equal(bytes.length,length);
  const hashes=[];
  for(let frame=0;frame<6;frame++){
   const {data}=await sharp(bytes).extract({left:frame*768,top:0,width:768,height:768}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
   hashes.push(createHash('sha256').update(data).digest('hex'));let solid=0,transparent=0,bottom=-1,top=768,edge=0;
   for(let y=0;y<768;y++)for(let x=0;x<768;x++){
    const a=data[(y*768+x)*4+3];if(a===0)transparent++;
    if(a<160)continue;solid++;bottom=Math.max(bottom,y);top=Math.min(top,y);if(x<4||x>763||y<4||y>763)edge++;
   }
   assert.ok(solid>30000,`${id} ${name} ${frame} empty`);assert.ok(transparent>400000);assert.equal(edge,0);
   assert.ok(bottom>=697&&bottom<=703,`${id} ${name} sole${bottom}`);
   if(frame===0)assert.ok(Math.abs((bottom-top+1)*art.runtimeScale-470)<4,`${id} ${name} apparent scale`);
   count++;
  }
  assert.equal(new Set(hashes).size,6,`${id} ${name} duplicate native frames`);
 }
 assert.equal(count,42);
});

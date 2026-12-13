import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {createMotionPreview,motionPreviewFrames,motionPreviewRecipe,motionPreviewRecipeKey,motionPreviewCacheKey,MOTION_PREVIEW_VERSION} from '../../tools/lib/motion-preview.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
// Measured independently on Darwin/ARM64 and Linux/x64 with the same original
// masters. These are exact container and decoded RGBA goldens, not tolerances.
const goldens=[
 ['belga','agachar',6,'616484d75f09ca536911eb9677330155dd88946e5f0be09ad479358acaa2ff1c','f4ddd90c7c40f7f9ebe1ae64c9e66e3e7926d73ef45cc0c1fd9f23d28fab8eba','7329f8a35b852ac9b953695c29de16326b36ab30d45691392b8d9170d78c3940'],
 ['belga','parado',6,'9267569215d6799822675ff6093e144170d9ab2fcfaedd9df187cef32b653129','3d0f9edade1bbbf5604b4b359ff272230e29c18f8bf0af410393daf12dea5a79','4881a8c6059f6882ebd27e55596063c21834e981fa0074f306e1709fc167bc71'],
 ['mdep','parado',10,'1bee1be279bded9901828a0b5d5b178214a28fad58c7b023b7b20b1045909cc8','d9453458651f97c3c01678740cda320f6ee9ee9ed7557c2550df181abee8cfd8','1f42b00cb3fac12eca6ec683fddeb608a327352b85beb93d94bec7d257fd3d98'],
 ['franco','parado',12,'17c67856a72e4e468c9fecec002fbac200944c3de2149d89b07bb37333f85e3f','63c520a6b80f62b22aa8cbb823233612fdd08e28b102b5f8f3c03fdc97b20912','47ba7f469df60213c104068395954d676fb3603fe24a8234bb1b0a6bf9b19dc8'],
 ['mdep-exclusive-20261212','golpe-4M',6,'bb325ced74938f39d0eef214a1548f9558bb5bcc6c92a22f37dfa5bb2ea51b46','4f931dec64971b1f190d5725be84f955646ea46e4e0c133a8e0151ef3844d71b','2aa89cb8e4c2e9a94648ccebd7dcdbb02c6bdd56a50cde0e2d756ff1be9762af'],
 ['belga-exclusive-20261212','golpe-5LLL',6,'3fcae6f9ffd325315a003c379fdace792f20a0fbb929c63d9cccf5a16e2e596c','457566130b991b155d4ab8e50f5d4bff4cbb0927c21a08d287e9be58a37a07ec','9e2850fc0da46b2870c3f96d3a921823791072402ca2948563a89927b8aae191']
];
for(const [pack,name,frames,sourceSha,webpSha,rgbaSha]of goldens)test(`canonical preview matches Darwin/Linux golden ${pack}/${name}`,async()=>{
 const file=new URL(`../../production/sprites/final/${pack}/${name}.webp`,import.meta.url),original=await fs.readFile(file);
 assert.equal(sha(original),sourceSha,'approved master bytes');
 const result=await createMotionPreview(original),metadata=await sharp(result.bytes).metadata();
 assert.equal(result.frames,frames);assert.equal(result.cell,128);
 assert.deepEqual([result.width,result.height,metadata.width,metadata.height],[128*frames,128,128*frames,128]);
 assert.ok(metadata.hasAlpha);assert.equal(sha(result.bytes),webpSha,'canonical WebP bytes');
 assert.equal(sha(await sharp(result.bytes).ensureAlpha().raw().toBuffer()),rgbaSha,'all RGBA channels exact');
 assert.equal(sha(await fs.readFile(file)),sourceSha,'master remains unchanged');
});

test('preview recipe version, cache side and codec identity exclude stale v1 cache keys',()=>{
 const source='a'.repeat(64),versions={sharp:'0.35.5',vips:'8.18.7',webp:'1.6.0'};
 assert.equal(MOTION_PREVIEW_VERSION,2);
 const recipe=motionPreviewRecipe(128,versions),key=motionPreviewCacheKey(source,128,versions);
 assert.equal(recipe.version,2);assert.equal(recipe.input,'full-decoded-rgba8');assert.equal(recipe.intermediate,'resized-rgba8');
 assert.equal(recipe.resize,'lanczos3');assert.deepEqual([recipe.quality,recipe.alphaQuality,recipe.effort],[90,100,3]);
 assert.deepEqual(recipe.codecs,versions);assert.equal(key,`v2-${source}-${motionPreviewRecipeKey(128,versions)}`);
 assert.notEqual(key,`${source}-128`);assert.notEqual(key,motionPreviewCacheKey(source,192,versions));
 assert.notEqual(key,motionPreviewCacheKey('b'.repeat(64),128,versions));
 for(const field of ['sharp','vips','webp'])assert.notEqual(key,motionPreviewCacheKey(source,128,{...versions,[field]:'changed'}),field+' invalidates cache');
 assert.throws(()=>motionPreviewCacheKey('not-a-sha'),/SHA-256/);
 for(const side of [0,63,193,128.5,NaN])assert.throws(()=>motionPreviewRecipe(side),/64\.\.192/);
});

test('source validation requires square horizontal cells, alpha and at most 24 complete drawings',()=>{
 for(const frames of [1,6,10,12,24])assert.equal(motionPreviewFrames({width:frames*500,height:500,hasAlpha:true}),frames);
 for(const metadata of [
  {width:3000,height:500,hasAlpha:false},
  {width:3001,height:500,hasAlpha:true},
  {width:500,height:3000,hasAlpha:true},
  {width:12500,height:500,hasAlpha:true},
  {width:0,height:0,hasAlpha:true}
 ])assert.throws(()=>motionPreviewFrames(metadata),/Invalid motion preview source/);
});

test('encoder enforces source alpha and requested bounded dimensions',async()=>{
 const rgb=await sharp({create:{width:96,height:16,channels:3,background:'#bf5837'}}).png().toBuffer();
 await assert.rejects(createMotionPreview(rgb),/alpha required/);
 const rgba=await sharp({create:{width:96,height:16,channels:4,background:{r:191,g:88,b:55,alpha:.5}}}).png().toBuffer();
 const result=await createMotionPreview(rgba,{side:64});
 assert.deepEqual([result.frames,result.width,result.height],[6,384,64]);
 await assert.rejects(createMotionPreview(rgba,{side:200}),/64\.\.192/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';
import {ENCODING_VERSION,hash,encodeAsset,cellHashes} from '../../tools/lib/asset-encoding.mjs';
import {legacyRedirect} from '../../tools/lib/site-redirect.mjs';
import {writePwa} from '../../tools/lib/pwa.mjs';
import {createMotionPreview} from '../../tools/lib/motion-preview.mjs';
const exec=promisify(execFile),checker=path.resolve('tools/check-site.mjs');

test('compact delivery verifies embedded arena posters and still rejects a missing external asset',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'compact-posters-'));
 try{
  await fs.mkdir(path.join(root,'assets'));await fs.mkdir(path.join(root,'dist'));
  const bytes=await sharp({create:{width:16,height:9,channels:4,background:'#78384a'}}).webp({lossless:true}).toBuffer();
  const original=path.join(root,'master.webp'),sha256=hash(bytes),url='assets/'+sha256+'.webp';
  await fs.writeFile(original,bytes);await fs.writeFile(path.join(root,url),bytes);
  await fs.writeFile(path.join(root,'dist/salvadores-nacionais.html'),legacyRedirect);
  const globals={SPRITES:{},SPRITEPOSTERS:{},STAGEPOSTERS:{palco:'data:image/webp;base64,'+bytes.toString('base64')},STAGEPACKS:{palco:{assets:{miniatura:{url}}}},COMIC_UI:null};
  await writePwa(path.join(root,'index.html'));
  await fs.writeFile(path.join(root,'index.html'),'<link rel="manifest" href="app.webmanifest"><link rel="apple-touch-icon" href="app-icons/icon-180.png">'+Object.entries(globals).map(([k,v])=>'window.__'+k+'='+JSON.stringify(v)+';').join('')+'\n');
  await fs.writeFile(path.join(root,'asset-manifest.json'),JSON.stringify({version:ENCODING_VERSION,assets:{[original]:{originalSha256:sha256,sha256,bytes:bytes.length,changed:false}}}));
  const {stdout}=await exec(process.execPath,[checker,'--root='+root]);
  assert.equal(JSON.parse(stdout.trim()).passed,true);
  await fs.unlink(path.join(root,url));
  await assert.rejects(exec(process.execPath,[checker,'--root='+root]),/ENOENT/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

async function fixture(t,{frames=6,staticPoster=false}={}){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'compact-animation-posters-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.mkdir(path.join(root,'assets'));await fs.mkdir(path.join(root,'dist'));
 await fs.writeFile(path.join(root,'dist/salvadores-nacionais.html'),legacyRedirect);
 await writePwa(path.join(root,'index.html'));
 const pack='fixture-alpha',name='golpe-test',cell=192,width=cell*frames,raw=Buffer.alloc(width*cell*4);
 // Different silhouettes, colors and translucent edges in every drawing.
 for(let f=0;f<frames;f++)for(let y=20;y<176;y++)for(let x=22+f%5;x<148-f%7;x++){
  const at=(y*width+f*cell+x)*4;
  raw[at]=49+f*13+x%7;raw[at+1]=83+y%11;raw[at+2]=115+(x+y)%13;
  raw[at+3]=x<25+f%5||y<23?96:y>172?176:255;
 }
 const master=await sharp(raw,{raw:{width,height:cell,channels:4}}).webp({lossless:true,effort:0}).toBuffer();
 const preview=staticPoster
  ?await sharp(master).extract({left:0,top:0,width:cell,height:cell}).webp({lossless:true,effort:0}).toBuffer()
  :(await createMotionPreview(master)).bytes;
 const folder=path.join(root,'masters/production/sprites/final',pack);await fs.mkdir(folder,{recursive:true});
 const manifest={version:ENCODING_VERSION,assets:{}},state={};
 async function writeAsset(kind,bytes){
  const original=path.join(folder,(kind==='poster'?'__first-':'')+name+'.webp');
  const encoded=await encodeAsset(bytes,{force:true,effort:0});
  if(state[kind])await fs.unlink(path.join(root,state[kind].url));
  const url='assets/'+encoded.record.sha256+'.webp';
  await fs.writeFile(original,bytes);await fs.writeFile(path.join(root,url),encoded.bytes);
  manifest.assets[original]=encoded.record;state[kind]={original,url,bytes,record:encoded.record};
 }
 async function save(){
  const globals={SPRITES:{[pack]:{[name]:state.master.url}},SPRITEPOSTERS:{[pack]:{[name]:state.poster.url}},STAGEPOSTERS:{},STAGEPACKS:{},COMIC_UI:null};
  const links='<link rel="manifest" href="app.webmanifest"><link rel="apple-touch-icon" href="app-icons/icon-180.png">';
  await fs.writeFile(path.join(root,'index.html'),links+Object.entries(globals).map(([k,v])=>'window.__'+k+'='+JSON.stringify(v)+';').join('')+'\n');
  await fs.writeFile(path.join(root,'asset-manifest.json'),JSON.stringify(manifest));
 }
 await writeAsset('master',master);await writeAsset('poster',preview);await save();
 assert.equal(state.master.record.changed,true,'fixture exercises the distributed RGB-grid transform');
 assert.ok(state.master.record.maxRGBError>0&&state.master.record.maxRGBError<=2);
 return {root,frames,cell,master,preview,state,writeAsset,save,run:()=>exec(process.execPath,[checker,'--root='+root])};
}

test('compact sprite delivery preserves exact native legacy first-cell posters',async t=>{
 const f=await fixture(t,{staticPoster:true});
 const {stdout}=await f.run(),result=JSON.parse(stdout.trim());
 assert.equal(result.passed,true);assert.equal(result.checked,2);assert.equal(result.alphaChanges,0);
});

test('compact sprite delivery still rejects a wrong legacy first-cell poster with an updated manifest',async t=>{
 const f=await fixture(t,{staticPoster:true});
 const wrong=await sharp(f.master).extract({left:f.cell,top:0,width:f.cell,height:f.cell}).webp({lossless:true,effort:0}).toBuffer();
 await f.writeAsset('poster',wrong);await f.save();
 await assert.rejects(f.run(),/exact poster/);
});

for(const frames of [6,12])test(`compact sprite delivery accepts all ${frames} preview drawings derived before the site's RGB transform`,async t=>{
 const f=await fixture(t,{frames});
 assert.equal(f.state.poster.record.changed,true,'fixture also quantizes the published preview');
 const {stdout}=await f.run(),result=JSON.parse(stdout.trim());
 assert.equal(result.passed,true);assert.equal(result.checked,2);assert.equal(result.optimized,2);assert.equal(result.alphaChanges,0);
});

test('compact animation preview rejects corrupted source pixels even when its manifest is updated',async t=>{
 const f=await fixture(t),{data,info}=await sharp(f.preview).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 for(let y=48;y<76;y++)for(let x=42;x<70;x++){
  const at=(y*info.width+3*128+x)*4;if(!data[at+3])continue;
  data[at]=255;data[at+1]=3;data[at+2]=211;
 }
 const wrong=await sharp(data,{raw:info}).webp({lossless:true,effort:0}).toBuffer();
 await f.writeAsset('poster',wrong);await f.save();
 await assert.rejects(f.run(),/original animation preview derives exactly from original master/);
});

test('compact animation preview rejects a repeated first drawing even when its manifest is updated',async t=>{
 const f=await fixture(t),first=await sharp(f.preview).extract({left:0,top:0,width:128,height:128}).png().toBuffer();
 const wrong=await sharp({create:{width:128*f.frames,height:128,channels:4,background:{r:0,g:0,b:0,alpha:0}}})
  .composite(Array.from({length:f.frames},(_,i)=>({input:first,left:i*128,top:0}))).webp({lossless:true,effort:0}).toBuffer();
 const decoded=await sharp(wrong).ensureAlpha().raw().toBuffer();
 assert.equal(new Set(cellHashes(decoded,128*f.frames,128)).size,1,'negative fixture repeats exactly one drawing');
 await f.writeAsset('poster',wrong);await f.save();
 await assert.rejects(f.run(),/original animation preview derives exactly from original master/);
});

test('compact animation preview rejects an alpha change even when its manifest is updated',async t=>{
 const f=await fixture(t),{data,info}=await sharp(f.preview).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const pixel=data.findIndex((value,index)=>index%4===3&&value===255);
 assert.ok(pixel>=0);data[pixel]=254;
 const wrong=await sharp(data,{raw:info}).webp({lossless:true,effort:0}).toBuffer();
 await f.writeAsset('poster',wrong);await f.save();
 await assert.rejects(f.run(),/original animation preview derives exactly from original master/);
});

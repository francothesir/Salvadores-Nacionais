import {execFileSync} from 'node:child_process';
import {validateHeroAssetDelivery,heroAssetDelivery} from './lib/hero-asset-delivery.mjs';
// Independent verification against the committed masters, not just the encoder's report.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {hash,compareRGBA,cellHashes,ENCODING_VERSION} from './lib/asset-encoding.mjs';
import {legacyRedirect} from './lib/site-redirect.mjs';
import {createMotionPreview} from './lib/motion-preview.mjs';
const option=n=>process.argv.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3);
const root=path.resolve(option('root')||'_site'),report=option('report');
sharp.concurrency(1);sharp.cache({memory:8,items:8,files:0});
const manifest=JSON.parse(await fs.readFile(path.join(root,'asset-manifest.json'),'utf8'));
assert.equal(manifest.version,ENCODING_VERSION);
assert.equal(await fs.readFile(path.join(root,'dist/salvadores-nacionais.html'),'utf8'),legacyRedirect,'previously shared game URL remains available');
const html=await fs.readFile(path.join(root,'index.html'),'utf8'),names=['SPRITES','SPRITEPOSTERS','STAGEPOSTERS','STAGEPACKS','COMIC_UI'],globals={};
assert.match(html, /rel="manifest" href="app.webmanifest"/);
assert.match(html, /rel="apple-touch-icon" href="app-icons\/icon-180.png"/);
const appManifest=JSON.parse(await fs.readFile(path.join(root,'app.webmanifest'),'utf8'));
assert.equal(appManifest.start_url,'./index.html');assert.equal(appManifest.scope,'./');assert.equal(appManifest.display,'standalone');
for(const size of [180,192,512]){const icon=await sharp(path.join(root,`app-icons/icon-${size}.png`)).metadata();assert.equal(icon.width,size);assert.equal(icon.height,size);}
assert.deepEqual(appManifest.icons.map(icon=>icon.src),[192,512].map(size=>`app-icons/icon-${size}.png`));
for(let i=0;i<names.length;i++){
 const marker='window.__'+names[i]+'=',start=html.indexOf(marker)+marker.length;
 assert.ok(start>=marker.length);
 const end=i<names.length-1?html.indexOf(';window.__'+names[i+1]+'=',start):html.indexOf(';\n',start);
 assert.ok(end>start);globals[names[i]]=JSON.parse(html.slice(start,end));
}
const urls=new Set();
const musicStart=html.indexOf('window.__SOUNDTRACK=');
if(musicStart>=0){const start=musicStart+'window.__SOUNDTRACK='.length;const music=JSON.parse(html.slice(start,html.indexOf(';\n',start)));for(const track of Object.values(music))urls.add(track.url);}
for(const packs of [globals.SPRITES,globals.SPRITEPOSTERS])for(const pack of Object.values(packs))for(const url of Object.values(pack))urls.add(url);
assert.deepEqual(Object.keys(globals.STAGEPOSTERS).sort(),Object.keys(globals.STAGEPACKS).sort(),'every current arena has an embedded preview');
for(const [id,url] of Object.entries(globals.STAGEPOSTERS)){
 assert.match(url,/^data:image\/webp;base64,/,'arena preview is available before external packs');
 const image=await sharp(Buffer.from(url.slice(url.indexOf(',')+1),'base64')).metadata();
 assert.ok(image.width>0&&image.width<=640&&image.height>0&&image.height<=360,id+' valid compact preview');
}
for(const pack of [...Object.values(globals.STAGEPACKS),globals.COMIC_UI].filter(Boolean))for(const asset of Object.values(pack.assets))urls.add(asset.url);
const remoteByURL=new Map(Object.entries(manifest.assets).flatMap(([file,record])=>{const url=validateHeroAssetDelivery(file,record);return url?[[url,{file,record}]]:[]}));
for(const url of urls){if(remoteByURL.has(url))continue;assert.match(url,/^assets\/[a-f0-9]{64}\.[a-z0-9]+$/);assert.ok((await fs.stat(path.join(root,url))).isFile(),url);}
const actualFiles=(await fs.readdir(path.join(root,'assets'))).sort();
assert.deepEqual(actualFiles,[...urls].filter(u=>!remoteByURL.has(u)).map(u=>u.slice(7)).sort(),'only local assets used by the game are published');
const readDelivered=url=>remoteByURL.has(url)?fs.readFile(remoteByURL.get(url).file):fs.readFile(path.join(root,url));
let checked=0,optimized=0,originalBytes=0,deliveredBytes=0,maxRGBError=0,minPsnr=Infinity;
for(const [file,record] of Object.entries(manifest.assets)){
 const original=await fs.readFile(file);assert.equal(hash(original),record.originalSha256,file+' original');
 const remote=validateHeroAssetDelivery(file,record),url=remote||'assets/'+record.sha256+path.extname(file);assert.ok(urls.has(url),file+' is reachable');
 if(remote){const tracked=execFileSync('git',['rev-parse',record.delivery.commit+':'+file],{encoding:'utf8'}).trim();assert.deepEqual(heroAssetDelivery(file,original,record.delivery.commit,tracked),record.delivery,file+' independently verified commit/tree/blob');}
 const bytes=await readDelivered(url);assert.equal(hash(bytes),record.sha256,file+' delivery');
 assert.equal(bytes.length,record.bytes);originalBytes+=original.length;deliveredBytes+=bytes.length;
 if(record.changed){
  const a=await sharp(original).ensureAlpha().raw().toBuffer({resolveWithObject:true}),b=await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(a.info.width,b.info.width);assert.equal(a.info.height,b.info.height);
  const proof=compareRGBA(a.data,b.data);assert.equal(proof.alphaChanges,0,file+' alpha');assert.ok(proof.maxRGBError<=2,file+' colour');
  assert.equal(proof.alphaSha256,record.alphaSha256);assert.equal(proof.maxRGBError,record.maxRGBError);
  const sourceCells=cellHashes(a.data,a.info.width,a.info.height),runtimeCells=cellHashes(b.data,b.info.width,b.info.height);
  assert.deepEqual(sourceCells,record.originalCells);assert.deepEqual(runtimeCells,record.encodedCells);
  assert.equal(new Set(sourceCells).size,new Set(runtimeCells).size,file+' independent drawings');
  maxRGBError=Math.max(maxRGBError,proof.maxRGBError);if(proof.psnr!==null)minPsnr=Math.min(minPsnr,proof.psnr);optimized++;
 }
 checked++;if(checked%100===0)console.log('Verified '+checked+' assets');
}
// Match a published URL back to its original input, including deduplicated URLs.
// A distribution RGB transform must never become the source of a new preview.
const originalsByURL=new Map();
for(const [file,record]of Object.entries(manifest.assets)){
 const url=validateHeroAssetDelivery(file,record)||'assets/'+record.sha256+path.extname(file);
 const entries=originalsByURL.get(url)||[];entries.push({file,record});originalsByURL.set(url,entries);
}
async function originalSprite(url,pack,name){
 const entries=originalsByURL.get(url)||[];
 const named=entries.filter(({file})=>path.basename(path.dirname(file))===pack&&path.basename(file,path.extname(file))===name);
 const candidates=named.length?named:entries;
 assert.ok(candidates.length,pack+'/'+name+' original input is present in asset manifest');
 assert.equal(new Set(candidates.map(({record})=>record.originalSha256)).size,1,pack+'/'+name+' unambiguous original input');
 const {file,record}=candidates[0],bytes=await fs.readFile(file);
 assert.equal(hash(bytes),record.originalSha256,pack+'/'+name+' original input remains unchanged');
 return bytes;
}
// Native legacy posters retain exact first-cell pixels after distribution.
// Bounded animation previews must retain the complete master frame count and
// match the independently regenerated original derivative before RGB encoding.
for(const [pack,posters]of Object.entries(globals.SPRITEPOSTERS))for(const [name,url]of Object.entries(posters)){
 const stripURL=globals.SPRITES[pack]?.[name];assert.ok(stripURL,pack+'/'+name);
 const originalStrip=await originalSprite(stripURL,pack,name),originalPoster=await originalSprite(url,pack,'__first-'+name);
 const source=await sharp(originalStrip).metadata(),posterSource=await sharp(originalPoster).metadata();
 const deliveredStrip=await readDelivered(stripURL),deliveredPoster=await readDelivered(url);
 const full=await sharp(deliveredStrip).metadata(),poster=await sharp(deliveredPoster).metadata();
 assert.deepEqual([full.width,full.height],[source.width,source.height],pack+'/'+name+' distributed master dimensions');
 assert.deepEqual([poster.width,poster.height],[posterSource.width,posterSource.height],pack+'/'+name+' distributed preview dimensions');
 if(posterSource.width===source.height&&posterSource.height===source.height){
  const normalize=data=>{for(let i=0;i<data.length;i+=4)if(!data[i+3])data.fill(0,i,i+3);return data;};
  const first=await sharp(deliveredStrip).extract({left:0,top:0,width:full.height,height:full.height}).ensureAlpha().raw().toBuffer();
  const pixels=await sharp(deliveredPoster).ensureAlpha().raw().toBuffer();
  assert.ok(normalize(first).equals(normalize(pixels)),pack+'/'+name+' exact poster');
 }else{
  const frames=source.width/source.height;
  assert.ok(Number.isInteger(frames)&&frames>=1&&frames<=24,pack+'/'+name+' valid original master frame count');
  assert.equal(posterSource.height,128,pack+'/'+name+' bounded animation preview cell');
  assert.equal(posterSource.width,128*frames,pack+'/'+name+' complete animation preview frame count');
  assert.ok(posterSource.hasAlpha&&poster.hasAlpha,pack+'/'+name+' animation preview alpha');
  const expected=(await createMotionPreview(originalStrip)).bytes;
  assert.equal(hash(originalPoster),hash(expected),pack+'/'+name+' original animation preview derives exactly from original master');
 }
}
const result={passed:true,checked,optimized,originalBytes,deliveredBytes,maxRGBError,minPsnr:Number.isFinite(minPsnr)?minPsnr:null,alphaChanges:0,allDrawingsPreserved:true,allReferencesValidated:true,remoteAvailabilityChecked:remoteByURL.size===0,allLinksLocalAndPresent:remoteByURL.size===0,immutableRemoteAssets:remoteByURL.size};
if(report)await fs.writeFile(report,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));

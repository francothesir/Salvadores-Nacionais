import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync}from'node:fs';import{createHash}from'node:crypto';import sharp from'sharp';
import{BELEM_LAYERS,BELEM_OBJECTS,stageFrame,stageLayerWidth}from'../../src/data/belem-stage.js';
import{registerBelemStage,loadBelemStage,expectBelemStage,requestBelemStage,belemFallbackReady,drawBelemFallback,drawBelemStage,drawBelemGround,belemStageStatus}from'../../src/render/belem-stage.js';
import{drawBelemSkyOverscan}from'../../src/render/belem-sky.js';
const root=new URL('../../production/stages/belem/',import.meta.url);
const manifest=()=>JSON.parse(readFileSync(new URL('manifest.json',root)));
test('Belém has all 36 produced groups, 46 delivered files and intact source hashes',async()=>{
 const m=manifest();assert.equal(m.groups,36);assert.equal(m.assetGroups.length,36);assert.equal(Object.keys(m.assets).length,46);
 for(const g of m.assetGroups)assert.equal(g.status,'produced',g.id);
 for(const[id,a]of Object.entries(m.assets)){
  const bytes=readFileSync(new URL(a.path,root));assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256,id);
  if(a.kind==='audio'){assert.ok(a.seconds>=4,id);assert.ok(a.peak<.95,id);assert.ok(a.rms>0,id);continue;}
  const meta=await sharp(bytes).metadata();assert.equal(meta.width,a.width,id);assert.equal(meta.height,a.height,id);
  if(a.frames===6){assert.equal(meta.width,3000,id);assert.equal(meta.height,500,id);assert.ok(meta.hasAlpha,id);const hashes=new Set();
   for(let f=0;f<6;f++){const data=await sharp(bytes).extract({left:f*500,top:0,width:500,height:500}).ensureAlpha().raw().toBuffer();
    hashes.add(createHash('sha256').update(data).digest('hex'));
    for(let n=0;n<500;n++)for(const p of[n,499*500+n,n*500,n*500+499])assert.equal(data[p*4+3],0,id+' frame '+f+' edge');
   }assert.equal(hashes.size,6,id+' distinct frames');
  }
 }
});
test('Layer canvases cover the entire camera travel; objects stay behind the fighting floor',()=>{
 const m=manifest();for(const l of BELEM_LAYERS)assert.ok(m.assets[l.id].width>=stageLayerWidth(l.factor),l.id);
 assert.equal(new Set(BELEM_OBJECTS.map(o=>o.id)).size,BELEM_OBJECTS.length);
 for(const o of BELEM_OBJECTS){assert.ok(m.assets[o.asset],o.id);assert.ok(o.y<=826,o.id);assert.ok(o.factor>=0&&o.factor<=1.05,o.id);}
 for(const fps of[4,5,6]){const frames=Array.from({length:360},(_,i)=>stageFrame(i,fps));assert.deepEqual([...new Set(frames)].sort(),[0,1,2,3,4,5]);assert.equal(stageFrame(360,fps),0);}
});
test('Missing essential art retains the procedural stage without any duplicate draw',async()=>{
 const previous=globalThis.Image;
 globalThis.Image=class{width=1920;height=1080;set src(value){this.url=value;queueMicrotask(()=>value==='missing'?this.onerror?.():this.onload?.());}async decode(){if(this.url==='missing')throw Error('404');}};
 try{const assets=Object.fromEntries(['ceu','horizonte','agua','arquitetura','feira','calcamento'].map(id=>[id,{kind:'layer',url:id==='arquitetura'?'missing':id}]));
  const result=await loadBelemStage({assets,groups:36});assert.equal(result.ready,false);assert.deepEqual(result.errors,['arquitetura']);
  assert.equal(drawBelemStage({drawImage(){assert.fail('must not overlay a partially loaded stage');}},340,0),false);assert.equal(belemStageStatus().loaded,5);
 }finally{globalThis.Image=previous;}
});
test('Ground covers every scanline and moves exactly with fighters at their foot plane',()=>{
 const capture=cam=>{const calls=[];drawBelemGround({drawImage(...a){calls.push(a);},createLinearGradient(){return{addColorStop(){}};},fillRect(){}},{},cam);return calls;};
 const a=capture(0),b=capture(10);
 for(let y=826;y<1080;y+=2){const row=b.filter(v=>v[6]===y);assert.ok(row.length);assert.ok(row[0][5]<=0);assert.ok(row.at(-1)[5]+row.at(-1)[7]>=1920);}
 const footA=a.find(v=>v[6]===930),footB=b.find(v=>v[6]===930);assert.equal(footA[5]-footB[5],10);
});

test('Both bunting rows use four painted supports at the same depth and explicit knots',()=>{
 const m=manifest(),mast=m.assets['mastro-bandeirolas'];assert.equal(mast.origin,'reused-palco');assert.equal(mast.sourceAsset,'mastro-bandeirolas');assert.equal(mast.sha256,mast.sourceSha256);assert.equal(mast.sha256,'39f5749c3e4bc5835c7eabc575d3913ca3dbea62353af6befd8c972fd64105c5');
 assert.deepEqual(m.objects,BELEM_OBJECTS);assert.equal(m.supplementalGroups.length,1);assert.equal(m.assetGroups.length,36);
 const supports=BELEM_OBJECTS.filter(o=>o.asset==='mastro-bandeirolas');assert.equal(supports.length,4);
 for(const o of BELEM_OBJECTS.filter(o=>o.asset.startsWith('bandeirolas-'))){assert.equal(o.suspension.anchors.length,2);for(const a of o.suspension.anchors){const pole=supports.find(p=>p.id===a.objectId);assert.ok(pole);assert.equal(pole.factor,o.factor);assert.equal(pole.y,826);assert.equal(o.suspension.tolerance,8);}}
});

test('Belém opaque sky underpaints both reflected joins without extra full-sized canvases',()=>{
 const calls=[],rects=[],c={save(){},restore(){},translate(){},scale(){},beginPath(){},clip(){},rect(...v){rects.push(v);},getTransform(){return{a:.4,b:0,c:0,d:.4};},drawImage(...v){calls.push(v);}};
 const image={width:1920,height:1080},view={top:-1400,width:5056};
 drawBelemSkyOverscan(c,image,1920,1080,view);
 // Two device pixels on either side of each join, for zoom as low as .4.
 assert.ok(rects.some(r=>r[1]===view.top&&r[3]>-view.top),'world-y0 joins have opaque sky beneath the cached background');
 for(const edge of [1920,3840])assert.ok(calls.some(a=>a.length===9&&a[3]===1&&a[5]===edge-5&&a[7]===10),'opaque source edge covers '+edge);
 assert.equal(calls.filter(a=>a.length===5).length,3,'all three reflected tiles cover the widest aerial viewport');
 const before=calls.length;drawBelemSkyOverscan(c,image,1920,1080,{top:0,width:1920});assert.equal(calls.length,before,'ground camera does not paint overscan');
});

test('Belém retries a settled failed load and deduplicates pending/retry requests',async()=>{
 const previous=globalThis.Image,calls=new Map();let fail=true;
 globalThis.Image=class{width=1920;height=1080;set src(value){this.url=value;calls.set(value,(calls.get(value)||0)+1);queueMicrotask(()=>fail&&value==='arquitetura'?this.onerror?.():this.onload?.());}async decode(){if(fail&&this.url==='arquitetura')throw Error('temporary404');}};
 try{
  let release;const scheduled=new Promise(resolve=>{release=resolve;});expectBelemStage(scheduled);
  assert.equal(requestBelemStage(),scheduled);assert.equal(requestBelemStage({retry:true}),scheduled);release();await scheduled;
  const pack={groups:36,assets:Object.fromEntries(['ceu','horizonte','agua','arquitetura','feira','calcamento'].map(id=>[id,{kind:'layer',url:id}]))};
  const first=loadBelemStage(pack);assert.equal(requestBelemStage(),first);assert.equal(requestBelemStage({retry:true}),first);
  assert.equal((await first).ready,false);const failedAttempts=calls.get('arquitetura');assert.ok(failedAttempts>=1);
  fail=false;const next=requestBelemStage();assert.notEqual(next,first);assert.equal(requestBelemStage(),next);assert.equal(requestBelemStage({retry:true}),next);
  assert.equal((await next).ready,true);assert.equal(calls.get('arquitetura'),failedAttempts+1);
  assert.equal(requestBelemStage(),next);assert.equal(calls.get('arquitetura'),failedAttempts+1,'ready arena is reused');
  const forced=requestBelemStage({retry:true});assert.notEqual(forced,next);assert.equal(requestBelemStage({retry:true}),forced);assert.equal((await forced).ready,true);assert.equal(calls.get('arquitetura'),failedAttempts+2);
 }finally{globalThis.Image=previous;}
});

test('registering Belém defers all image requests until the encounter needs it',async()=>{
 const previous=globalThis.Image,calls=[];
 globalThis.Image=class{width=1920;height=1080;set src(url){calls.push(url);queueMicrotask(()=>this.onload?.());}async decode(){}};
 try{
  const pack={groups:36,assets:Object.fromEntries(['ceu','horizonte','agua','arquitetura','feira','calcamento'].map(id=>[id,{kind:'layer',url:'deferred-belem-'+id}]))};
  registerBelemStage(pack);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,0,'metadata must not download art');
  const loading=requestBelemStage();assert.equal(requestBelemStage(),loading);
  assert.equal((await loading).ready,true);assert.equal(calls.length,6);
  assert.equal(requestBelemStage(),loading);assert.equal(calls.length,6);
 }finally{globalThis.Image=previous;}
});

test('Ver-o-Peso waits for late layers and uses a native composite only on failure',async t=>{
 const previous=globalThis.Image;
 t.after(()=>{globalThis.Image=previous;});
 let failLayer;
 const layer=new Promise((_,reject)=>{failLayer=reject;});
 globalThis.Image=class {
  width=1920;height=1080;
  set src(value){this.url=value;queueMicrotask(()=>this.onload?.());}
  async decode(){if(this.url==='late')await layer;}
 };
 const loading=loadBelemStage({assets:{
  carregamento:{kind:'ui',url:'full-size'},arquitetura:{kind:'layer',url:'late'}
 }});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(belemFallbackReady(),false);
 failLayer(Error('missing'));
 await loading;
 assert.equal(belemFallbackReady(),true);
 const calls=[];
 assert.equal(drawBelemFallback({drawImage(...args){calls.push(args);}}),true);
 assert.equal(calls.length,1);
 assert.deepEqual(calls[0].slice(1),[0,0,1920,1080]);
});

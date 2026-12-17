import test from 'node:test';
import assert from 'node:assert/strict';
import {mobileBackingSize} from '../../src/ui/mobile-resolution.js';
test('each quality step saves real pixels in portrait and short DPR1 landscape',()=>{
 for(const [w,h,dpr,portrait] of [[390,219.375,2,true],[333,263,1,false],[504,278,2,false],[280,157.5,1,true],[800,656,.75,false]]){
  let pixels=Infinity;
  for(const scale of [1,.875,.75,.625]){
   const r=mobileBackingSize(w,h,{dpr,portrait,scale});
   assert.ok(r.pixels<pixels,`${w}x${h} scale ${scale}`);pixels=r.pixels;
   assert.ok(Math.abs(r.width/r.height-w/h)<.01);
   assert.ok(Math.abs(r.effectiveScale-scale)<.025);
  }
 }
});
test('native quality keeps the existing size floors and high-DPR cap',()=>{
 assert.equal(mobileBackingSize(333,263).height,320);
 assert.equal(mobileBackingSize(333,263,{scale:.625}).height,200);
 assert.equal(mobileBackingSize(390,219.375,{portrait:true,dpr:2}).width,784);
 assert.equal(mobileBackingSize(390,219.375,{portrait:true,dpr:2,scale:.625}).width,496);
 assert.deepEqual(mobileBackingSize(504,278,{dpr:3}),mobileBackingSize(504,278,{dpr:2}));
});

test('unclamped landscape levels preserve the original pixel budget without double rounding',()=>{
 const heights=[1,.875,.75,.625].map(scale=>mobileBackingSize(503.9,278,{dpr:2,scale}).height);
 assert.deepEqual(heights,[560,488,416,344]);
});

test('native budgets preserve positive display densities below one as well as high-DPR caps',()=>{
 for(const dpr of [.5,.75,1,1.25,2,3]){
  const landscape=mobileBackingSize(800,656,{dpr});
  assert.equal(landscape.height,Math.max(320,Math.min(1080,Math.round(656*Math.min(dpr,2)/8)*8)));
  const portrait=mobileBackingSize(1024,576,{dpr,portrait:true});
  assert.equal(portrait.width,Math.min(1280,Math.max(768,Math.round(1024*Math.min(dpr,2)/16)*16)));
 }
});

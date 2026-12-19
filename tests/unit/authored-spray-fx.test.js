import test from 'node:test';import assert from 'node:assert/strict';
import {ALL} from '../../src/data/characters/index.js';import {HERO_ART_ACTIONS} from '../../src/data/hero-art-actions.js';
import {drawSprite,registerSprites} from '../../src/render/sprites.js';import {authoredSprayState,drawAuthoredSprayFx} from '../../src/render/authored-spray-fx.js';
const context=()=>({images:[],circles:[],save(){},restore(){},translate(){},rotate(){},scale(){},drawImage(...args){this.images.push(args)},beginPath(){},arc(x,y,r){this.circles.push({x,y,r});},fill(){}});
for(const face of [1,-1])test(`native spray ${face} starts at calibrated can and stops at the real active window`,async t=>{
 const oldImage=globalThis.Image,old=HERO_ART_ACTIONS.chapuh['golpe-2M'];
 globalThis.Image=class{width=9216;height=768;naturalWidth=9216;naturalHeight=768;set src(v){queueMicrotask(()=>this.onload());}};
 t.after(()=>{globalThis.Image=oldImage;HERO_ART_ACTIONS.chapuh['golpe-2M']=old;});
 const move=ALL.chapuh.moves['2M'],map=Array.from({length:30},(_,i)=>Math.min(11,Math.floor(i*12/30))),pack='nozzle-test-'+face;
 const point=face>0?[500,620]:[268,500],attachments=Array.from({length:12},()=>({nozzle:point}));
 HERO_ART_ACTIONS.chapuh['golpe-2M']={[face>0?'right':'left']:{pack,runtimeScale:.768,timeline:{sfToDrawing:map},attachments}};
 await registerSprites(pack,{'golpe-2M':'nozzle-native'},{trueAlpha:true,material:false,lazy:false,frames:12,cellSize:768,prefetch:false});
 const f={ch:ALL.chapuh,state:'attack',sf:0,face,y:0,vx:0,vy:0,move,moveKey:'2M'};
 for(const sf of [9,10,14,15]){
  f.sf=sf;drawSprite(context(),f,sf);const state=authoredSprayState(f),active=sf>=10&&sf<=14,c=context();assert.ok(state);assert.equal(state.active,active);assert.equal(drawAuthoredSprayFx(c,f),true);assert.equal(c.circles.length,active?16:0);
  if(active){assert.ok(Math.abs(c.circles[0].x-state.nozzle.x)<1e-8);assert.ok(Math.abs(c.circles[0].y-state.nozzle.y)<1e-8);for(const p of c.circles)assert.ok(p.x+p.r<=move.hits[0].box.x+move.hits[0].box.w+1e-8,'ink cannot imply extra horizontal reach');}
 }
 if(face===-1){
 await registerSprites('chapuh-fx',{'fx-spray-preto':'ink'},{trueAlpha:true,material:false,lazy:false,frames:4,cellSize:768,prefetch:false});
 for(const sf of [10,12,14]){
  f.sf=sf;drawSprite(context(),f,sf);
  const c=context();
  assert.equal(drawAuthoredSprayFx(c,f),true);
  assert.equal(c.images.length,1);
  assert.equal(c.circles.length,0);
  assert.ok(c.images[0][7]>0 && c.images[0][8]>0);
 }
 }
 f.sf++;assert.equal(drawAuthoredSprayFx(context(),f),false,'a stale sample keeps the full fallback path');
});

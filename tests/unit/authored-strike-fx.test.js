import test from 'node:test';
import assert from 'node:assert/strict';
import {ALL} from '../../src/data/characters/index.js';
import {HERO_ART_ACTIONS} from '../../src/data/hero-art-actions.js';
import {drawSprite,registerSprites,getDrawnAuthoredAction} from '../../src/render/sprites.js';
import {authoredStrikeFxState,drawAuthoredStrikeFx} from '../../src/render/authored-strike-fx.js';

function context(){return{paths:[],strokes:0,save(){},restore(){},translate(){},rotate(){},scale(){},drawImage(){},beginPath(){},
 moveTo(...p){this.paths.push(p);},quadraticCurveTo(...p){this.paths.push(p.slice(0,2),p.slice(2));},stroke(){this.strokes++;}};}

for(const id of ['majis','chapuh','dney'])test(`${id} authored5L contact cue follows only the drawn pose and real active window`,async t=>{
 const previousImage=globalThis.Image;
 globalThis.Image=class{width=9216;height=768;naturalWidth=9216;naturalHeight=768;set src(value){queueMicrotask(()=>this.onload());}};
 t.after(()=>{globalThis.Image=previousImage;});
 const ch=ALL[id],move=ch.moves['5L'],original=structuredClone(move),item=HERO_ART_ACTIONS[id]['golpe-5L'].right;
 await registerSprites(item.pack,{'golpe-5L':'unit-fixture'},{lazy:false,prefetch:false,trueAlpha:true,material:false,frames:12,cellSize:768});
 const f={ch,state:'attack',sf:move.hits[0].from-1,face:1,y:0,vx:0,vy:0,move,moveKey:'5L'};
 for(const sf of [move.hits[0].from-1,move.hits[0].from,move.hits[0].to,move.hits[0].to+1]){
  f.sf=sf;const c=context();assert.equal(drawSprite(c,f,100),true);
  assert.ok(getDrawnAuthoredAction(f,'golpe-5L'));
  const active=sf>=move.hits[0].from&&sf<=move.hits[0].to;
  assert.equal(authoredStrikeFxState(f).active,active);
  assert.equal(drawAuthoredStrikeFx(c,f),true,'authored art owns its cue even when suppressing the recovery arc');
  assert.equal(c.strokes,active?1:0,'no contact stroke in preparation or recovery');
  if(active){const b=move.hits[0].box;for(const [x,y]of c.paths){assert.ok(x>=b.x&&x<=b.x+b.w);assert.ok(y>=-b.y-b.h&&y<=-b.y);}}
 }
 f.sf++;assert.equal(getDrawnAuthoredAction(f,'golpe-5L'),null,'sample expires when the clock changes before a draw');
 assert.equal(drawAuthoredStrikeFx(context(),f),false);
 assert.deepEqual(move,original);
});

test('unapproved facing and missing authored sample retain the complete legacy effect path',async t=>{
 const previousImage=globalThis.Image,original=HERO_ART_ACTIONS.chapuh['golpe-5L'];
 globalThis.Image=class{width=3072;height=768;naturalWidth=3072;naturalHeight=768;set src(value){queueMicrotask(()=>this.onload());}};
 HERO_ART_ACTIONS.chapuh['golpe-5L']={right:original.right};
 t.after(()=>{globalThis.Image=previousImage;HERO_ART_ACTIONS.chapuh['golpe-5L']=original;});
 await registerSprites('chapuh',{'golpe-5L':'legacy-fixture'},{lazy:false,prefetch:false,trueAlpha:true,material:false});
 const f={ch:ALL.chapuh,state:'attack',sf:4,face:-1,y:0,vx:0,vy:0,move:ALL.chapuh.moves['5L'],moveKey:'5L'};
 const c=context();assert.equal(drawSprite(c,f,1),true);
 assert.equal(getDrawnAuthoredAction(f,'golpe-5L'),null);
 assert.equal(authoredStrikeFxState(f),null);
 assert.equal(drawAuthoredStrikeFx(c,f),false);
});

// A held end-of-contact sample must not extend the generic trail by one SF.
test('new normal art suppresses preparation/recovery trails while preserving active character FX',async t=>{
 const previousImage=globalThis.Image;
 globalThis.Image=class{width=9216;height=768;naturalWidth=9216;naturalHeight=768;set src(v){queueMicrotask(()=>this.onload());}};
 t.after(()=>{globalThis.Image=previousImage;});
 const ch=ALL.dney,move=ch.moves['6M'],item=HERO_ART_ACTIONS.dney['golpe-6M']?.right;
 assert.ok(item,'the reviewed native6M must be present');
 await registerSprites(item.pack,{'golpe-6M':'normal-fixture'},{lazy:false,prefetch:false,trueAlpha:true,material:false,frames:12,cellSize:768});
 const f={ch,state:'attack',sf:0,face:1,y:0,vx:0,vy:0,move,moveKey:'6M'};
 for(const sf of [20,21,23,24]){f.sf=sf;const c=context();assert.equal(drawSprite(c,f,100),true);const active=sf>=21&&sf<=23;assert.equal(authoredStrikeFxState(f).active,active);assert.equal(drawAuthoredStrikeFx(c,f),!active);assert.equal(c.strokes,0);}
 f.sf=25;assert.equal(drawAuthoredStrikeFx(context(),f),false,'without a current drawn sample use the full legacy path');
});

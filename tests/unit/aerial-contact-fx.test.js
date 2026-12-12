import test from 'node:test';import assert from 'node:assert/strict';
import {ALL} from '../../src/data/characters/index.js';import {SYS} from '../../src/data/system.js';
import {createMatch,step} from '../../src/core/match.js';
import {hurtbox,worldBox} from '../../src/core/fighter.js';
import {attackRecipe,logicalInput,trainingGuardInput} from '../../tools/validate-authored-attacks-browser.mjs';
import {aerialContactFxEvent} from '../../src/render/aerial-contact-fx.js';
import {createFx,fxEvents} from '../../src/render/fx.js';
for(const face of [1,-1])for(const blocked of [false,true])test(`real aerial ${blocked?'block':'hit'} FX follows the world contact, facing${face}, without rewriting combat events`,()=>{
 const st=createMatch({chars:[ALL.dney,ALL.trunks],training:false,seed:73});while(st.phase==='intro')step(st);for(let n=0;n<60;n++)step(st);
 st.f[0].x=1200;st.f[1].x=1200+face*180;step(st);
 let observed=0;
 const advance=input=>{
  const foe=blocked?trainingGuardInput(st):logicalInput();step(st,input,foe);
  for(const e of st.events)if(e.t===(blocked?'block':'hit')){
   const before=JSON.stringify(st),point=aerialContactFxEvent(e,st);assert.notEqual(point,e);
   assert.equal(JSON.stringify(st),before);assert.ok(point.y>e.y+100,'air height cannot collapse to a grounded spark');
   const target=worldBox(st.f[1],hurtbox(st.f[1]));assert.ok(point.x>=target.l&&point.x<=target.r);assert.ok(point.y>=target.b&&point.y<=target.t);
   const fx=createFx();fxEvents(fx,st);assert.equal(JSON.stringify(st),before);
   const particles=fx.parts.filter(p=>blocked?p.k==='ring':p.k==='spark'||p.name==='impacto');assert.ok(particles.length);
   for(const p of particles){assert.equal(p.x,point.x);assert.equal(p.y,SYS.GROUND_Y-point.y);}
   observed++;
  }
 };
 const recipe=attackRecipe('dney','jM',face);
 for(const op of recipe.steps){if(op.until==='air'){for(let n=0;n<op.maxTicks&&st.f[0].state!=='air';n++)advance(op.input);}else for(let n=0;n<op.ticks;n++)advance(op.input);}
 for(let n=0;n<60;n++)advance(logicalInput());assert.equal(observed,1);
});
test('grounded strikes and projectile contacts keep their original presentation event',()=>{
 const att={ch:ALL.dney,state:'attack',y:0,move:ALL.dney.moves['5M'],moveKey:'5M'},st={f:[att,{ch:ALL.trunks}]};
 for(const e of [{t:'hit',side:0,key:'5M'},{t:'hit',side:0,key:'jM',kind:'shot'},{t:'perfect',side:1},{t:'hit',side:0,key:'jM',thrown:true}])assert.equal(aerialContactFxEvent(e,st),e);
});

test('unrelated FX fixtures without character metadata keep the original event',()=>{const e={t:'hit',side:0,key:'SA3'};assert.equal(aerialContactFxEvent(e,{f:[{hp:100},{ch:ALL.franco}]}),e);});
for(const face of [1,-1])for(const delay of [10,11,12,13])test(`a real high aerial KO retains its unique standing collision, facing${face}, delay${delay}`,()=>{
 const st=createMatch({chars:[ALL.dney,ALL.trunks],training:false,seed:73});while(st.phase==='intro')step(st);for(let n=0;n<60;n++)step(st);
 st.f[0].x=1200;st.f[1].x=1200+face*180;step(st);st.f[1].hp=1;
 step(st,logicalInput({y:1}));while(st.f[0].state!=='air')step(st);for(let n=0;n<delay;n++)step(st);
 step(st,logicalInput({L:1}));let observed=false;
 for(let n=0;n<60;n++){
  for(const e of st.events)if(e.t==='hit'){
   const before=JSON.stringify(st),point=aerialContactFxEvent(e,st),att=st.f[0],hit=att.move.hits.find(h=>att.sf>=h.from&&att.sf<=h.to),box=worldBox(att,hit.box);
   assert.equal(st.f[1].state,'ko');assert.equal(st.f[1].y,1);assert.notEqual(point,e);assert.ok(point.y>=box.b&&point.y<=480);assert.equal(JSON.stringify(st),before);observed=true;
  }
  if(observed)break;step(st);
 }
 assert.ok(observed);
});

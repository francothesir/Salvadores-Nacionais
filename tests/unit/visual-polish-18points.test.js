import test from 'node:test';
import assert from 'node:assert/strict';
import{HEROES,BOSSES}from'../../src/data/characters/index.js';
import{createMatch,step}from'../../src/core/match.js';
import{startMove,worldBox}from'../../src/core/fighter.js';
import{resolveCombat}from'../../src/core/combat.js';
import{hurtRegions}from'../../src/core/contact.js';
import{aerialContactFxEvent}from'../../src/render/aerial-contact-fx.js';
import{fightCameraView,fighterCameraBounds,cameraPoint}from'../../src/render/fight-camera.js';
import{mechanicHudLayout}from'../../src/render/hud-layout.js';
import{fighterShadow,bodyCompression}from'../../src/render/scene-presentation.js';
import{locomotionClock}from'../../src/render/locomotion-clock.js';

test('camera frames double jumps and corners in three HUD layouts, preserving simulation',()=>{
 for(const ch of[...HEROES,...BOSSES])for(const opts of[{}, {compactHud:true},{portrait:true}]){
  const s=createMatch({chars:[ch,HEROES[0]],training:true});s.phase='fight';s.f[0].x=110;s.f[1].x=500;let v;
  for(let i=0;i<100;i++){
   step(s,{y:i===0||i===20?1:0},{});const before=JSON.stringify(s);v=fightCameraView(s.f,v,1000/60,opts);assert.equal(JSON.stringify(s),before);
   for(const f of s.f){const b=fighterCameraBounds(f);assert.ok(cameraPoint(v,f.x,b.top).y>=v.safeTop-.01,ch.id+' head');assert.ok(cameraPoint(v,b.left,930).x>=-.01);assert.ok(cameraPoint(v,b.right,930).x<=1920.01);}
   assert.ok(Math.abs(cameraPoint(v,1300,930).y-930)<.001);assert.ok(Math.abs(cameraPoint(v,1300,v.bottom).y-1080)<.001);
  }
 }
});
test('camera follows the same target after one second at30/60/120Hz',()=>{
 const s=createMatch({chars:[HEROES[0],HEROES[1]]});s.f[0].x=1400;s.f[1].x=1950;
 const a=[30,60,120].map(hz=>{let v={x:500,zoom:1};for(let i=0;i<hz;i++)v=fightCameraView(s.f,v,1000/hz);return v.x;});assert.ok(Math.max(...a)-Math.min(...a)<1e-8);
});
test('boundary impacts are placed on the actual receiving body, both facings',()=>{
 let n=0;
 for(const ch of[...HEROES,...BOSSES])for(const key of['5L','5M','5H','5S','6S','6H','4M','c1','c2'])for(const face of[1,-1]){
  const m=ch.moves[key],h=m?.hits.find(h=>h.guard!=='throw');if(!h||m.air||m.crouch)continue;
  const s=createMatch({chars:[ch,HEROES[0]],training:true});s.phase='fight';const[a,b]=s.f;a.x=1300;a.face=face;a.super=3000;b.x=a.x+face*(h.box.x+h.box.w+45);
  if(!startMove(s,a,key))continue;a.sf=h.from;const regions=hurtRegions(b).map(box=>worldBox(b,box));resolveCombat(s);
  for(const e of s.events.filter(e=>e.t==='hit')){const f=aerialContactFxEvent(e,s);assert.ok(e.contact);assert.ok(regions.some(r=>f.x>=r.l&&f.x<=r.r&&f.y>=r.b&&f.y<=r.t),ch.id+' '+key);n++;}
 }assert.ok(n>80,'contacts '+n);
});
test('HUD gives labels, charges and helper text separate disjoint areas',()=>{
 for(const n of[0,1,2,3,4,6,12])for(const right of[false,true]){const l=mechanicHudLayout({pips:n},right);assert.ok(l.label.y+11<l.text.y-10);const x0=right?l.text.x-l.text.width:l.text.x,x1=x0+l.text.width;for(const p of l.pips)assert.ok(p.x+p.w<=x0||p.x>=x1);assert.ok(l.text.width>100);}
});
test('shadow fades/softens with altitude, widens down, remains absent on clones',()=>{
 const s=createMatch({chars:[HEROES[0],HEROES[1]]}),f=s.f[0],g=fighterShadow(f);f.y=550;const a=fighterShadow(f);assert.ok(a.alpha<g.alpha/2);assert.ok(a.softness>g.softness);f.y=0;f.state='knockdown';assert.ok(fighterShadow(f).rx>g.rx*1.5);f.ghost=true;assert.equal(fighterShadow(f),null);
});
test('step cadence slows24% under Tremor and stops at an actual wall',()=>{
 const samples=[];
 for(const frost of[0,2]){const s=createMatch({chars:[HEROES[2],HEROES[0]],training:true});s.phase='fight';s.f[1].x=2300;s.f[0].status.frost=frost;s.f[0].status.frostT=999;let clock;
  for(let i=0;i<28;i++){step(s,{x:1},{});clock=locomotionClock(s.f[0]);}samples.push(clock);
  s.f[0].x=2490;s.f[1].state='ko';s.f[1].x=1800;s.f[0].face=-1;locomotionClock(s.f[0]);let last;
  for(let i=0;i<10;i++){step(s,{x:1},{});const t=locomotionClock(s.f[0]);if(i>1)assert.equal(t,last);last=t;}
 }assert.ok(Math.abs(samples[1]/samples[0]-.76)<1e-6);
});
test('all fighters preserve body proportions through jump anticipation and landing',()=>{
 for(const ch of [...HEROES,...BOSSES])for(const state of ['prejump','land','idle','crouch','attack'])for(const sf of [0,1,3,12]){
  const f={ch,state,sf,landFrames:3},before=JSON.stringify(f);
  assert.deepEqual(bodyCompression(f),{x:1,y:1},ch.id+' '+state);
  assert.equal(JSON.stringify(f),before);
 }
});

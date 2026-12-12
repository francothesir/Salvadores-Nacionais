import test from 'node:test';import assert from 'node:assert/strict';
import {ALL} from '../../src/data/characters/index.js';import {HERO_ART_ACTIONS} from '../../src/data/hero-art-actions.js';
import {drawSprite,registerSprites} from '../../src/render/sprites.js';
import {authoredLaserState,drawAuthoredLaserFx} from '../../src/render/authored-laser-fx.js';
const context=()=>({lines:[],polygons:[],globalAlpha:1,stack:[],save(){this.stack.push({globalAlpha:this.globalAlpha,fillStyle:this.fillStyle});},restore(){Object.assign(this,this.stack.pop());},translate(){},rotate(){},scale(){},drawImage(){},beginPath(){this.path=[];},arc(){this.path.push(['arc']);},closePath(){this.path.push(['close']);},fill(){if(this.path[0]?.[0]==='move')this.polygons.push({path:this.path.map(p=>[...p]),alpha:this.globalAlpha,color:this.fillStyle});},moveTo(x,y){this.start=[x,y];this.path.push(['move',x,y]);},lineTo(x,y){this.end=[x,y];this.path.push(['line',x,y]);},stroke(){this.lines.push([this.start,this.end]);}});
for(const face of [1,-1])test(`laser starts at the drawn pupil, keeps native facing ${face}, and only emits in real pulses`,async t=>{
 const Image=globalThis.Image,old=HERO_ART_ACTIONS.dney['golpe-SA3'];globalThis.Image=class{width=9216;height=768;naturalWidth=9216;naturalHeight=768;set src(v){queueMicrotask(()=>this.onload());}};
 t.after(()=>{globalThis.Image=Image;if(old)HERO_ART_ACTIONS.dney['golpe-SA3']=old;else delete HERO_ART_ACTIONS.dney['golpe-SA3'];});
 const move=ALL.dney.moves.SA3,map=Array.from({length:move.total},(_,i)=>Math.min(11,Math.floor(i*12/move.total))),attachments=Array.from({length:12},(_,i)=>({eyes:[400+i,150+i]})),pack='laser-optical-'+face;
 HERO_ART_ACTIONS.dney['golpe-SA3']={[face<0?'left':'right']:{pack,runtimeScale:.768,timeline:{sfToDrawing:map},attachments}};
 await registerSprites(pack,{'golpe-SA3':'optical'},{trueAlpha:true,material:false,lazy:false,frames:12,cellSize:768,prefetch:false});
 const f={ch:ALL.dney,state:'attack',sf:0,face,y:0,vx:0,vy:0,move,moveKey:'SA3'};
 for(const sf of [14,15,17,18,22,24,25,43,45,46,52,56,57,63]){
  f.sf=sf;drawSprite(context(),f,sf);const index=map[sf],state=authoredLaserState(f);assert.ok(state);
  assert.ok(Math.abs(state.eyes.x-(400+index-384)*.768*face)<1e-8);assert.ok(Math.abs(state.eyes.y-(150+index-700)*.768)<1e-8);
  const active=move.hits.some(h=>sf>=h.from&&sf<=h.to);assert.equal(state.active,active);const c=context();assert.equal(drawAuthoredLaserFx(c,f),true);assert.equal(c.lines.length,active?3:0);if(active)assert.equal(c.lineCap,'butt','laser endpoint does not add a round cap beyond the real front edge');
  assert.equal(c.polygons.length,active?1:0,'the damage envelope only appears during real pulses');
  if(active){const b=state.box,open=Math.max(b.x,state.eyes.x+24),envelope=c.polygons[0];assert.equal(envelope.alpha,.14);assert.equal(envelope.color,'#ff3045');assert.deepEqual(envelope.path,[['move',state.eyes.x,state.eyes.y],['line',open,-(b.y+b.h)],['line',b.x+b.w,-(b.y+b.h)],['line',b.x+b.w,-b.y],['line',open,-b.y],['close']]);}
  for(const [start,end]of c.lines){assert.deepEqual(start,[state.eyes.x,state.eyes.y]);assert.equal(end[0],state.edge);assert.equal(end[1],state.eyes.y);}
 }
 f.sf++;assert.equal(authoredLaserState(f),null,'a stale draw cannot supply an optical point');assert.equal(drawAuthoredLaserFx(context(),f),false);
});

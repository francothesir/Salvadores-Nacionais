import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { installSpriteDrawCapture } from './lib/sprite-draw-capture.mjs';
import { pathToFileURL } from 'node:url';
import { ALL } from '../src/data/characters/index.js';
import { SYS } from '../src/data/system.js';
import { HERO_ART_ACTIONS } from '../src/data/hero-art-actions.js';
import { createMatch, step } from '../src/core/match.js';
import { spriteOptions } from '../src/render/sprite-profiles.js';
import { THROW_ART_PROFILES } from '../src/render/throw-art-profiles.js';

export const ATTACK_HEROES = ['majis', 'chapuh', 'dney'];
export const FIRST_NORMALS = ['2L', '2M', '2H', '5M', '5H', '6M'];
// Playwright emits Chrome stderr/exit signals when this debug namespace is set.
if(process.argv.includes('--chrome-stderr=yes'))process.env.DEBUG=[process.env.DEBUG,'pw:browser'].filter(Boolean).join(',');
const NONE = { x: 0, y: 0, L: 0, M: 0, H: 0, S: 0, G: 0, T: 0, X: 0 };
export const logicalInput = extra => ({ ...NONE, ...extra });

/** Normal input recipes, shared by core and browser tests; no state/SF writes. */
export function attackRecipe(id, key, face = 1, turbo = false, options = {}) {
  const base = ALL[id]?.moves[key];
  if (!base || turbo && !base.turbo) throw Error(`Unsupported move ${id}/${key}${turbo ? '-turbo' : ''}`);
  const move = turbo ? base.turbo : base;
  const recipe = { id, key, face, turbo, action: 'golpe-' + key + (turbo ? '-turbo' : ''),
    setup: {}, steps: [], holdInput: null, duration: move.total };
  const pulse = raw => ({ input: logicalInput(raw), ticks: 1, target: true });
  if (key === 'click') { recipe.setup.ammo = 0; recipe.steps.push(pulse({ S: 1 })); return recipe; }
  if (key === 'SA1' || key === 'SA3') {
    recipe.setup.super = 3 * SYS.SUPER.stock;
    recipe.steps.push(pulse({ X: 1, y: key === 'SA1' ? -1 : 0 })); return recipe;
  }
  if (key === 'throw') { recipe.steps.push(pulse({ T: 1, x: options.backThrow ? -face : 0 })); if(options.backThrow){recipe.backThrow=true;recipe.holdUntilGrab=logicalInput({x:-face});} return recipe; }
  if (key === 'blindado') { recipe.steps.push(pulse({ G: 1, H: 1 })); return recipe; }
  if (key === 'c1') {
    recipe.steps.push({ input: logicalInput({ x: face }), ticks: 1 }, { input: logicalInput(), ticks: 1 }, pulse({ x: -face, L: 1 })); return recipe;
  }
  if (key === 'c2') {
    recipe.steps.push({ input: logicalInput({ y: -1 }), ticks: 1 }, { input: logicalInput(), ticks: 1 }, pulse({ x: face, M: 1 })); return recipe;
  }
  const raw = { [key.at(-1)]: 1 };
  if (key.startsWith('j')) {
    recipe.steps.push({ input: logicalInput({ y: 1 }), ticks: 1 }, { until: 'air', input: logicalInput(), maxTicks: 16 });
  } else if (key[0] === '2') raw.y = -1;
  else if (key[0] === '3') { raw.y = -1; raw.x = face; }
  else if (key[0] === '6') raw.x = face;
  else if (key[0] === '4') raw.x = -face;
  if (turbo) raw.G = 1;
  recipe.steps.push(pulse(raw));
  if (move.hold) { recipe.holdInput = logicalInput(raw); recipe.recommendedHoldTicks = move.hold.at + Math.min(54, move.hold.max); }
  return recipe;
}

export function moveFamily(id, key, move = ALL[id].moves[key]) {
  if (key === 'click') return 'empty-click';
  if (move.hold) return 'held-reload';
  if (move.type === 'throw') return 'throw';
  if (move.armor) return 'armor';
  if (move.type === 'super') return move.spawn.length ? 'super-projectiles' : 'super-multihit';
  if (move.air) return move.spawn.length ? 'air-projectile' : 'normal-air';
  if (move.spawn.length) return move.hits.length ? 'mixed-multihit-spawn' : 'projectile-or-helper';
  if (!move.hits.length) return 'utility-movement';
  return move.type === 'normal' ? 'normal-ground' : move.hits.length > 1 ? 'multihit' : 'special-melee';
}

export function attackCatalog() {
  return ATTACK_HEROES.flatMap(id => Object.entries(ALL[id].moves).filter(([key]) => key !== '5L').flatMap(([key, base]) =>
    [false, ...(base.turbo ? [true] : [])].flatMap(turbo => [1, -1].map(face => {
      const move = turbo ? base.turbo : base, direction = face > 0 ? 'right' : 'left', action = 'golpe-' + key + (turbo ? '-turbo' : '');
      return { id, key, action, face, direction, turbo, family: moveFamily(id, key, move), duration: move.total,
        hitWindows: move.hits.map(h => [h.from, h.to, h.guard]), spawns: move.spawn.map(s => s.at), cost: move.cost,
        hold: move.hold, optInNow: !!HERO_ART_ACTIONS[id]?.[action]?.[direction], recipe: attackRecipe(id, key, face, turbo) };
    }))));
}

/** Coverage diagnosis, not permission to lengthen a short move to show twelve. */
export function timelineCoverage(timeline, observedSF = []) {
  const map = timeline?.sfToDrawing || [];
  const invalidSF = [...new Set(observedSF)].filter(sf => !Number.isInteger(map[sf]) || map[sf] < 0 || map[sf] >= 12);
  const reachable = [...new Set(observedSF.map(sf => map[sf]).filter(i => Number.isInteger(i) && i >= 0 && i < 12))].sort((a, b) => a - b);
  return { reachable, missing: Array.from({ length: 12 }, (_, i) => i).filter(i => !reachable.includes(i)), invalidSF,
    mapDuration: map.length, observedSF: [...new Set(observedSF)].sort((a, b) => a - b),
    shortCore: map.length < 12 };
}

/** Real follow-up button pulses; reads clocks, never writes them. */
export function familyContinuationInput(scene,actor,tick) {
  if(scene?.mashLoops!=null&&actor.state==='attack'&&actor.moveKey==='5S'&&actor.mashLoops<scene.mashLoops)
    return logicalInput({S:tick%4>=2?1:0});
  return logicalInput();
}
export function familyScenes(item,move,extras=true) {
  if(move.hold)return[{kind:'tap',gap:1000,block:false,holdTicks:0},{kind:'hold',gap:1000,block:false,holdTicks:54},{kind:'hold-max',gap:1000,block:false,holdTicks:110}];
  const scenes=[{kind:'close-target',gap:item.key==='throw'?140:180,block:false,holdTicks:0},{kind:'training-guard',gap:item.key==='throw'?140:180,block:true,holdTicks:0},{kind:'far-target',gap:1000,block:false,holdTicks:0}];
  if(!extras)return scenes;
  if(item.id==='chapuh'&&item.key==='5S'&&move.flags.mash){scenes[0].kind='mash-0';scenes[0].controlScene={mashLoops:0};for(const loops of [1,2])scenes.push({kind:'mash-'+loops,gap:180,block:false,holdTicks:0,controlScene:{mashLoops:loops}});}
  if(item.id==='dney'&&['5S','6S','4S','jS','SA1'].includes(item.key)){scenes[0].kind='ammo-sufficient';scenes[0].setup={ammo:6};for(const ammo of [0,1])scenes.push({kind:'ammo-'+ammo,gap:180,block:false,holdTicks:0,setup:{ammo}});}
  if(item.id==='chapuh'&&['6S','4S'].includes(item.key)){scenes[0].kind='dog-ready';scenes[0].setup={dog:0};scenes.push({kind:'dog-cooldown',gap:180,block:false,holdTicks:0,setup:{dog:300}});}
  return scenes;
}

/** Same deterministic rules, inputs and guard policy as the browser fixture.
 * This is a mechanics oracle only; it cannot approve pixels, anatomy or FX.
 */
export function coreCombatSnapshot(st) {
  return {
    phase:st.phase,freeze:st.freeze,
    fighters:st.f.map(f=>({state:f.state,sf:f.sf,moveKey:f.moveKey,face:f.face,x:f.x,y:f.y,vx:f.vx,vy:f.vy,
      hp:f.hp,ginga:f.ginga,super:f.super,hitstop:f.hitstop,holdT:f.holdT,mashLoops:f.mashLoops,
      res:{...f.res},connected:f.connected,armorLeft:f.armorLeft,throwDir:f.throwDir})),
    entities:st.ents.map(e=>({id:e.id,owner:e.owner,kind:e.kind,behavior:e.behavior,x:e.x,y:e.y,vx:e.vx,vy:e.vy,
      age:e.age,life:e.life,delay:e.delay,hitCD:e.hitCD,hitsLeft:e.hitsLeft,moveKey:e.moveKey})),
    events:st.events.map(e=>({...e}))
  };
}
export function trainingGuardInput(st) {
  const a=st.f[0],o=st.f[1],low=a.state==='attack'&&a.move.hits[0]?.guard==='low';
  const high=a.y>0||(a.state==='attack'&&a.move.hits[0]?.guard==='high');
  return logicalInput({x:-(Math.sign(a.x-o.x)||1),y:low||!high?(high?0:-1):0});
}
export function coreAttackOracle({id,key,face=1,turbo=false,gap=180,block=false,setup={},holdTicks=0,followTicks=240,backThrow=false,controlScene=null}) {
  const recipe=attackRecipe(id,key,face,turbo,{backThrow}),st=createMatch({chars:[ALL[id],ALL.trunks],training:false,seed:setup.seed??73});
  while(st.phase==='intro')step(st);
  for(let n=0;n<60;n++)step(st);
  st.f[0].x=1200;st.f[1].x=1200+face*gap;step(st);
  if(block)for(let n=0;n<8;n++)step(st,logicalInput(),trainingGuardInput(st));
  const presets={...recipe.setup,...setup};
  if(presets.super!=null)st.f[0].super=presets.super;
  if(presets.ammo!=null){st.f[0].res.ammo=presets.ammo;st.f[0].res.auto=0;}
  if(presets.dog!=null)st.f[0].res.dog=presets.dog;
  const initial=coreCombatSnapshot(st),trace=[];
  const advance=raw=>{step(st,raw,block?trainingGuardInput(st):logicalInput());const row=coreCombatSnapshot(st);trace.push(row);return row;};
  for(const op of recipe.steps){
    if(op.until==='air'){for(let n=0;n<op.maxTicks&&st.f[0].state!=='air';n++)advance(op.input);assert.equal(st.f[0].state,'air');}
    else for(let n=0;n<op.ticks;n++)advance(op.input);
  }
  const expectedKey=id==='dney'&&presets.ammo===0&&key==='SA1'?null:id==='dney'&&presets.ammo===0&&['5S','6S','4S','jS'].includes(key)?'click':key;
  assert.equal(st.f[0].moveKey,expectedKey);
  for(let n=0;n<holdTicks;n++)advance(recipe.holdInput||logicalInput());
  for(let n=0;n<followTicks;n++)advance(backThrow&&st.f[0].state==='attack'&&st.f[0].moveKey==='throw'?recipe.holdUntilGrab:familyContinuationInput(controlScene,st.f[0],n));
  return {fixture:{id,key,face,turbo,gap,block,presets,holdTicks,followTicks,backThrow,controlScene},initial,trace};
}

export const INTERACTION_SCENES=['throw-forward','throw-back','throw-tech','armor-capacity','armor-after',...['S','H','X'].flatMap(btn=>['hit','block','whiff'].map(kind=>`cancel-${kind}-${btn}`))];
export function interactionPlan(id,face,scene) {
  assert.ok(INTERACTION_SCENES.includes(scene),'Unknown interaction scene');
  const key=scene.startsWith('throw-')?'throw':scene.startsWith('armor-')?'blindado':'5M';
  return{id,face,direction:face<0?'left':'right',scene,key,action:'golpe-'+key,gap:scene==='armor-after'||scene.includes('whiff')?1000:key==='throw'?140:180,
    setup:scene.endsWith('-X')?{super:3000}:{},guardWarm:scene.includes('block')?8:0,ticks:300};
}
/** P1 is real keyboard/touch in Chrome. CPU uses its normal queued-input path. */
export function interactionInputs(plan,snapshot,tick,memory) {
  const a=snapshot.fighters[0],o=snapshot.fighters[1],p=logicalInput(),cpu=logicalInput();
  if(plan.scene.includes('block'))cpu.G=1;
  if(tick===0){if(plan.key==='throw'){p.T=1;if(plan.scene==='throw-back')p.x=-plan.face;}else if(plan.key==='blindado'){p.G=p.H=1;if(plan.scene==='armor-capacity')cpu.L=1;}else p.M=1;return{player:p,cpu};}
  if(plan.scene==='throw-back'&&a.state==='attack'&&a.moveKey==='throw')p.x=-plan.face;
  if(plan.scene==='throw-tech'&&o.state==='thrown'&&!memory.techSent){cpu.T=1;memory.techSent=true;}
  if(plan.scene==='armor-capacity'&&snapshot.events.some(e=>e.t==='armor'&&e.side===0))cpu.L=1;
  if(plan.scene==='armor-after'&&a.state==='idle'&&!memory.lateSent){if(Math.abs(a.x-o.x)>180)cpu.x=Math.sign(a.x-o.x);else{cpu.L=1;memory.lateSent=true;}}
  if(plan.key==='5M'&&!memory.cancelSent&&a.state==='attack'&&a.moveKey==='5M'&&(a.connected||plan.scene.includes('whiff')&&a.sf>=ALL[plan.id].moves['5M'].hits.at(-1).to)){
    const button=plan.scene.at(-1);p[button]=1;if(button==='X')p.y=-1;memory.cancelSent=true;
  }
  return{player:p,cpu};
}
function interactionFixture(plan){
  const st=createMatch({chars:[ALL[plan.id],ALL.trunks],training:false,seed:73});while(st.phase==='intro')step(st);for(let n=0;n<60;n++)step(st);
  st.f[0].x=1200;st.f[1].x=1200+plan.face*plan.gap;step(st);
  if(plan.setup.super!=null)st.f[0].super=plan.setup.super;
  return st;
}
export function interactionCoreOracle(plan){
  const st=interactionFixture(plan),warm=[];
  for(let n=0;n<plan.guardWarm;n++){const input={player:logicalInput(),cpu:logicalInput({G:1})};step(st,input.player,input.cpu);warm.push({input,core:coreCombatSnapshot(st)});}
  const initial=coreCombatSnapshot(st),memory={},trace=[];
  for(let n=0;n<plan.ticks;n++){const input=interactionInputs(plan,coreCombatSnapshot(st),n,memory);step(st,input.player,input.cpu);trace.push({input,core:coreCombatSnapshot(st)});}
  return{plan,warm,initial,trace};
}
export function assertInteractionContract(plan,rows){
  const core=rows.map(r=>r.core||r),events=core.flatMap(r=>r.events),last=core.at(-1).fighters[0];
  assert.equal(last.state,'idle',plan.scene+' must recover');
  if(plan.key==='throw'){
    assert.equal(events.filter(e=>e.t==='grab').length,1);assert.equal(events.filter(e=>e.t==='tech').length,plan.scene==='throw-tech'?1:0);
    assert.equal(events.filter(e=>e.t==='hit'&&e.thrown).length,plan.scene==='throw-tech'?0:1);
    assert.equal(core[0].fighters[1].hp-core.at(-1).fighters[1].hp,plan.scene==='throw-tech'?0:ALL[plan.id].moves.throw.hits[0].dmg,'throw/tech HP result');
    assert.ok(core.some(r=>r.fighters[0].state==='throwing'&&r.fighters[0].throwDir===(plan.scene==='throw-back'?-1:1)));
  }else if(plan.key==='blindado'){
    const armor=events.filter(e=>e.t==='armor'&&e.side===0),hits=core.flatMap((r,i)=>r.events.filter(e=>e.t==='hit'&&e.side===1).map(e=>({event:e,previous:i?core[i-1].fighters[0]:null})));
    assert.equal(armor.length,plan.scene==='armor-capacity'?2:0);assert.equal(hits.length,1);
    if(plan.scene==='armor-capacity'){const a=hits[0].previous;assert.equal(a.state,'attack');assert.equal(a.moveKey,'blindado');assert.equal(a.armorLeft,0);assert.ok(a.sf<=ALL[plan.id].moves.blindado.armor.to,'third hit must exhaust capacity inside the window');}
    else assert.equal(hits[0].previous.state,'idle','outside-window probe hits after the real action ended');
  }else{
    const target={S:'5S',H:'5H',X:'SA1'}[plan.scene.at(-1)],starts=events.filter(e=>e.t==='move'&&e.side===0&&e.key===target);
    assert.equal(starts.length,plan.scene.includes('whiff')?0:1,plan.scene+' cancel result');
    assert.equal(events.filter(e=>e.t==='move'&&e.side===0&&e.key==='5M').length,1);
  }
}

export function normalReachProbe(id, key) {
  const st=createMatch({chars:[ALL[id],ALL.trunks],training:false,seed:81});
  while(st.phase==='intro')step(st);
  st.f[0].x=1200;st.f[1].x=2200;step(st);const origin=st.f[0].x;
  const recipe=attackRecipe(id,key,1);
  for(const op of recipe.steps)for(let i=0;i<(op.ticks||0);i++)step(st,op.input);
  let boundary=0;
  for(let n=0;n<ALL[id].moves[key].total+1;n++){
    const f=st.f[0];if(f.state==='attack')for(const h of f.move.hits)if(f.sf>=h.from&&f.sf<=h.to)
      boundary=Math.max(boundary,f.x-origin+h.box.x+h.box.w+SYS.BODY.stand.w/2);
    step(st);
  }
  return boundary;
}

export function expectedLegacyCrouchIndex(id) {
  const n=spriteOptions(id,Object.values(ALL)).frames;
  return Math.min(n-1,ALL[id].spriteCrouchHoldFrame??n-1);
}
/** Associate the drawn actor within the actual per-axis camera-shake bound.
 * A diagonal shake can exceed twenty units without moving the physical root.
 * Missing shake metadata is an instrumentation error, never an invented margin.
 */
export function actorBodyDraws(row,property='geometry') {
  assert.ok(Number.isFinite(row.renderShake)&&row.renderShake>=0,'Capture must include the rendered shake amplitude.');
  const actor=row.position[0],max=row.renderShake+.05;
  return row[property].filter(d=>Math.abs(d.root.x-(actor.x-row.camera))<=max&&Math.abs(d.root.y-(930-actor.y))<=max);
}
function actorLegacy(row) { return actorBodyDraws(row,'legacy'); }

/** QA oracle from approved asset metadata and core SF, never the drawn sample. */
export function expectedPairedThrowDrawing(id,f,victim){
  const ch=ALL[id];
  const profile=face=>{
    const direction=face<0?'left':'right',item=HERO_ART_ACTIONS[id]?.['golpe-throw']?.[direction];
    const pack=item?.pack||ch.spriteFacingPacks?.[direction]||id,p=THROW_ART_PROFILES[pack.replace(/-esquerda$/,'')];
    assert.ok(p,'Approved throw profile required for '+pack);
    return{...p,pack,face,scale:item?.runtimeScale??(ch.spriteScale||1)*(ch.spriteStripScale?.[pack]?.['golpe-throw']||1)};
  };
  let art=profile(f.face),index;
  if(f.state==='throwing'&&victim.state==='thrown'){
    const release=Math.max(0,Math.min(1,(f.sf-(SYS.THROW.tech+1))/(SYS.THROW.hold-1-(SYS.THROW.tech+1))));
    if(!release)index=art.hold;
    else if(release<.5)index=art.pull;
    else if(f.throwDir<0&&art.back!=null)index=art.back;
    else{if(f.throwDir<0)art=profile(-f.face);index=art.release;}
  }else if(f.state==='throwEnd'&&f.throwDir<0&&art.back==null&&['air_hit','ko'].includes(victim.state)){
    art=profile(-f.face);index=Math.min(art.frames-1,art.release+Math.floor(Math.max(0,f.sf-5)/8));
  }else return null;
  return{pack:art.pack,face:art.face,index,frames:art.frames,action:'golpe-throw',size:768*art.scale};
}

export function assertPairedThrowDrawing(row,id,label='paired throw'){
  const [f,victim]=row.core.fighters,expected=expectedPairedThrowDrawing(id,f,victim);
  if(!expected)return null;
  const actual=row.drawnSprite,body=actorBodyDraws(row);
  assert.ok(body.length,label+' must compose its paired native body');
  assert.ok(actual&&!actual.preview,label+' requires the full native atlas');
  assert.equal(actual.pack,expected.pack,label+' exact native facing pack');
  assert.equal(actual.action,expected.action,label+' exact throw action');
  assert.equal(actual.face,expected.face,label+' visual facing');
  assert.equal(actual.sf,f.sf,label+' current SF');
  assert.equal(actual.index,expected.index,label+' profile drawing');
  for(const draw of body){
    assert.ok(draw.composited&&draw.sourceToken,label+' composed source identity');
    assert.equal(draw.index,expected.index,label+' captured profile drawing');
    assert.equal(draw.sourceWidth,expected.frames*768,label+' native atlas size');
    assert.ok(Math.abs(draw.dest[2]-expected.size)<.001&&Math.abs(draw.dest[3]-expected.size)<.001,label+' native physical size');
  }
  return expected;
}
function assertHeldLegacy(rows,id,label) {
  const expected=expectedLegacyCrouchIndex(id);
  for(const row of rows){const draws=actorLegacy(row);assert.ok(draws.length,label+` SF${row.sf} has no composed legacy body`);assert.ok(draws.every(d=>d.composited&&d.index===expected),label+` SF${row.sf}: expected legacy crouch cell ${expected}, got ${draws.map(d=>d.index)}`);}
  return expected;
}

/** Exact source identity is scoped to the page and assigned by a WeakMap.
 * Matching index11 on a different atlas is never native continuity proof. */
export function assertNativeCrouchHold(rows,reference,meta,label='native low hold'){
  const expected=meta.timeline.sfToDrawing.at(-1),source=actorBodyDraws(reference).find(d=>d.composited);
  assert.equal(reference.state,'attack',label+' reference must be a real attack draw');
  assert.ok(source?.sourceToken,label+' requires a real source token from its preceding native attack');
  assert.equal(source.index,meta.timeline.sfToDrawing[reference.sf],label+' reference must match its actual attack SF');
  for(const row of rows){
    assert.equal(row.state,'crouch',label+' core stance');assert.equal(row.core.fighters[0].moveKey,null,label+' must not retain an attack');
    assert.equal(row.face,reference.face,label+' facing');
    const body=actorBodyDraws(row);assert.ok(body.length,label+' needs the actual composed native endpoint');
    assert.equal(actorLegacy(row).filter(d=>d.composited).length,0,label+' must not switch to a legacy model');
    for(const d of body){
      assert.ok(d.composited);assert.equal(d.index,expected,label+' declared endpoint');assert.equal(d.sourceToken,source.sourceToken,label+' same texture');assert.deepEqual(d.dest,source.dest,label+' stable local rectangle');
      for(let n=0;n<4;n++)assert.ok(Math.abs(d.matrixWorld[n]-source.matrixWorld[n])<.001,label+' stable local orientation and scale');
    }
  }
  return {sourceToken:source.sourceToken,index:expected,dest:source.dest,sourceWidth:source.sourceWidth};
}

/** Fresh posture chooses only approved metadata. A held attack endpoint is
 * checked separately against its own texture, never this posture atlas. */
export function freshCrouchMetadata(id,direction,library=HERO_ART_ACTIONS){
  return library[id]?.agachar?.[direction]||null;
}
export function assertFreshCrouchPosture(rows,id,meta,label='fresh crouch'){
  assert.ok(rows.length>=2,label+' needs descent start and settled samples');
  assert.equal(rows[0].sf,0,label+' must start at real SF0');
  if(!meta){
    for(const row of rows)assert.equal(actorBodyDraws(row).length,0,label+' legacy posture cannot masquerade as native');
    assert.ok(actorLegacy(rows[0]).some(d=>d.composited&&d.index===0),label+' legacy descent must begin at cell0');
    assertHeldLegacy([rows.at(-1)],id,label+' settled legacy');return {native:false,legacy:true};
  }
  assert.equal(meta.timeline?.sfToDrawing?.length,12,label+' approved posture duration');
  assert.equal(meta.timeline.sfToDrawing[0],0,label+' native descent starts at drawing0');assert.equal(meta.timeline.sfToDrawing.at(-1),11,label+' native descent settles at drawing11');
  let reference;
  for(const row of rows){
    assert.equal(row.state,'crouch');assert.equal(row.core.fighters[0].moveKey,null);
    const body=actorBodyDraws(row);assert.ok(body.length,label+' native posture must actually draw');assert.equal(actorLegacy(row).filter(d=>d.composited).length,0,label+' no legacy substitute for decoded posture');
    for(const d of body){
      assert.ok(d.composited&&d.sourceToken);assert.equal(d.index,meta.timeline.sfToDrawing[Math.min(row.sf,11)]);assert.equal(d.sourceWidth,9216);assert.ok(Math.abs(d.dest[2]-meta.runtimeScale*768)<.001&&Math.abs(d.dest[3]-meta.runtimeScale*768)<.001);
      if(reference){assert.equal(d.sourceToken,reference.sourceToken,label+' stable posture texture');assert.deepEqual(d.dest,reference.dest,label+' stable posture unit');}else reference=d;
    }
  }
  assert.ok(rows.at(-1).sf>=12,label+' must settle after the twelve real SF');
  return {native:true,legacy:false,sourceToken:reference.sourceToken,dest:reference.dest};
}
async function warmFreshCrouch(page,item,mobile){
  const meta=freshCrouchMetadata(item.id,item.direction),pack=meta?.pack||item.id;
  await applyBrowserInput(page,logicalInput({y:-1}),mobile);const requested=await page.evaluate(()=>__snTick());
  await page.waitForFunction(pack=>{__app.render();const status=__spriteLoadStatus(pack).agachar;if(status==='failed')throw Error('Approved crouch posture failed to decode');return status==='decoded';},pack);
  // A late decode cannot upgrade the first posture episode. Release through
  // normal input, then start a new real down episode with its ready texture.
  await applyBrowserInput(page,logicalInput(),mobile);const released=await page.evaluate(()=>__snTick());assert.equal(released.state,'idle');
  await applyBrowserInput(page,logicalInput({y:-1}),mobile);const fresh=await page.evaluate(()=>__snTick()),descent=[fresh];
  for(let n=0;n<12;n++)descent.push(await page.evaluate(()=>__snTick()));
  const before=descent.at(-1),postureProof=assertFreshCrouchPosture([fresh,before],item.id,meta);
  return {requested,released,fresh,before,descent,postureProof,pack};
}

export function lowHoldBindings(catalog=attackCatalog(),library=HERO_ART_ACTIONS){
  return catalog.filter(i=>library[i.id]?.[i.action]?.[i.direction]?.timeline?.endPosture==='crouch');
}

/** Prove the actual procedural beam, independently of renderer metadata alone.
 * Every expected origin is derived from the drawn source cell and full composed
 * body matrix; the hitbox edge stays in core world units, never sprite units.
 */
export function assertActualLaser(row,meta,move){
  const f=row.core.fighters[0];if(f.state!=='attack'||f.moveKey!=='SA3')return null;
  const body=actorBodyDraws(row),strokes=actorBodyDraws(row,'laserStrokes');
  assert.ok(body.some(d=>d.composited),'Laser proof needs an actually composed native body');
  const hit=move.hits.find(h=>f.sf>=h.from&&f.sf<=h.to),index=meta.timeline.sfToDrawing[f.sf];
  const colors=['rgba(255,28,50,0.22)','#ff3045','#fff8ee'],widths=[16,8,3];
  const canonical=color=>String(color).toLowerCase().replace(/\s/g,'').replace(',.22)',',0.22)');
  const beam=strokes.filter(d=>colors.includes(canonical(d.color))||widths.includes(d.width));
  const fills=actorBodyDraws(row,'laserFills').filter(d=>d.path.some(p=>p.op==='lineTo'||p.op==='rect'||p.op==='roundRect')||d.opaquePath);
  if(!hit){assert.equal(beam.length,0,`Laser must not stroke outside a core hit window SF${f.sf}`);assert.equal(fills.length,0,`Laser envelope must not fill outside a core hit window SF${f.sf}`);return {sf:f.sf,index,active:false,strokes:0,envelope:null};}
  const draw=body.find(d=>d.composited&&d.index===index),eye=meta.attachments?.[index]?.eyes;
  assert.ok(draw&&eye,'Laser needs the exact drawn index and its reviewed eye');
  const point=(m,x,y)=>({x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]});
  const eyeWorld=point(draw.matrixWorld,draw.dest[0]+eye[0]/768*draw.dest[2],draw.dest[1]+eye[1]/768*draw.dest[3]);
  const edgeWorld={x:draw.root.x+f.face*(hit.box.x+hit.box.w),y:eyeWorld.y};
  assert.equal(beam.length,3,`Laser must really stroke three layers SF${f.sf}`);
  const proofs=[];
  for(let n=0;n<3;n++){
    const d=beam[n];assert.ok(d.composited&&d.effectiveAlpha>0,'Laser stroke must reach the game canvas with nonzero alpha');
    assert.equal(d.opaquePath,false,'Opaque Path2D cannot certify a measured beam');
    assert.equal(d.width,widths[n]);assert.equal(canonical(d.color),colors[n]);assert.equal(d.cap,'butt');assert.equal(d.compositeOperation,'source-over');
    assert.equal(d.path.length,2);assert.equal(d.path[0].op,'moveTo');assert.equal(d.path[1].op,'lineTo');
    const start=d.path[0].world,end=d.path[1].world;
    for(const axis of ['x','y']){assert.ok(Math.abs(start[axis]-eyeWorld[axis])<.01,`Laser origin ${axis} disagrees with actual eye SF${f.sf}`);assert.ok(Math.abs(end[axis]-edgeWorld[axis])<.01,`Laser edge ${axis} disagrees with core box SF${f.sf}`);}
    const m=d.matrixWorld;assert.ok(Math.abs(Math.hypot(m[0],m[1])-1)<.001&&Math.abs(Math.hypot(m[2],m[3])-1)<.001,'Laser width must use world units');
    proofs.push({width:d.width,color:d.color,cap:d.cap,start,end,layer:d.layer,effectiveAlpha:d.effectiveAlpha});
  }
  assert.equal(fills.length,1,`Laser needs one actual filled envelope SF${f.sf}`);
  const fill=fills[0];assert.ok(fill.composited&&fill.effectiveAlpha>0,'Laser envelope must actually compose with nonzero alpha');
  assert.equal(fill.opaquePath,false,'Opaque filled Path2D is not measured envelope proof');assert.equal(fill.compositeOperation,'source-over');assert.equal(fill.fillRule,'nonzero');
  const color=canonical(fill.color),rgba=/^rgba\(255,28,50,(0?\.\d+|0|1(?:\.0+)?)\)$/.exec(color),styleAlpha=color==='#ff3045'?1:rgba?Number(rgba[1]):null;
  const effectiveOpacity=styleAlpha==null?null:styleAlpha*fill.effectiveAlpha;
  assert.ok(effectiveOpacity>0&&effectiveOpacity<1,'Laser envelope must have a measured translucent red fill');
  assert.ok(fill.path.every(p=>['moveTo','lineTo','closePath'].includes(p.op)),'Laser envelope must have a fully measured straight polygon');
  assert.equal(fill.path[0]?.op,'moveTo');assert.ok(fill.path.slice(1,-1).every(p=>p.op==='lineTo'),'Envelope must not contain disconnected subpaths');assert.equal(fill.path.at(-1)?.op,'closePath');
  const vertices=fill.path.filter(p=>p.op!=='closePath').map(p=>({x:(p.world.x-draw.root.x)*f.face,y:p.world.y-draw.root.y}));
  const eyeLocal={x:(eyeWorld.x-draw.root.x)*f.face,y:eyeWorld.y-draw.root.y},start=Math.max(hit.box.x,eyeLocal.x+24),edge=hit.box.x+hit.box.w,top=-(hit.box.y+hit.box.h),bottom=-hit.box.y;
  assert.ok(start<edge,'Laser envelope must have a positive principal rectangle');
  // Match the optical wedge plus all four rectangle corners, not a bbox:
  // a self-intersecting/bow-tie path can share a bbox and still omit volume.
  const expected=[eyeLocal,{x:start,y:top},{x:edge,y:top},{x:edge,y:bottom},{x:start,y:bottom}];
  if(vertices.length===6&&Math.abs(vertices.at(-1).x-vertices[0].x)<.01&&Math.abs(vertices.at(-1).y-vertices[0].y)<.01)vertices.pop();
  assert.equal(vertices.length,expected.length,'Laser envelope polygon must represent the eye wedge and rectangle');
  for(let n=0;n<expected.length;n++)for(const axis of ['x','y'])assert.ok(Math.abs(vertices[n][axis]-expected[n][axis])<.01,`Laser envelope vertex${n}/${axis} must preserve the active box volume SF${f.sf}`);
  const section=x=>{
    const ys=[];for(let n=0;n<vertices.length;n++){const a=vertices[n],b=vertices[(n+1)%vertices.length];if((a.x<=x&&b.x>x)||(b.x<=x&&a.x>x))ys.push(a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x));}
    ys.sort((a,b)=>a-b);return ys;
  };
  const sections=[start+(edge-start)*.0001,(start+edge)/2,edge-(edge-start)*.0001].map(x=>({x,ys:section(x)}));
  for(const cut of sections){assert.equal(cut.ys.length,2,'Laser envelope must continuously cover its main rectangle');assert.ok(Math.abs(cut.ys[0]-top)<.01&&Math.abs(cut.ys[1]-bottom)<.01,'Laser envelope must cover the full active vertical band');}
  return {sf:f.sf,index,active:true,eyeSource:eye,eyeWorld,edgeWorld,strokes:proofs,envelope:{color:fill.color,styleAlpha,effectiveAlpha:fill.effectiveAlpha,effectiveOpacity,layer:fill.layer,verticesLocal:vertices,principalRectangle:{left:start,right:edge,top,bottom},sections}};
}

/** A review file selects QA bindings; it never approves or publishes them. */
export function selectFamilyReview(catalog,review,filters={}){
  assert.ok(Array.isArray(review?.actions)&&review.actions.length,'Review must contain nonempty actions');
  const wanted=new Set(review.actions.map(i=>{assert.ok(i.character&&i.action&&['right','left'].includes(i.direction),'Invalid review binding');return `${i.character}/${i.action}/${i.direction}`;}));
  assert.equal(wanted.size,review.actions.length,'Duplicate review binding');
  const requested=catalog.filter(i=>wanted.has(`${i.id}/${i.action}/${i.direction}`)&&(!filters.heroes||filters.heroes.includes(i.id))&&(!filters.faces||filters.faces.includes(i.direction))&&(!filters.keys?.length||filters.keys.includes(i.key))&&(!filters.variants||filters.variants==='both'||i.turbo===(filters.variants==='turbo')));
  assert.ok(requested.length,'Review selection is empty after CLI filters');
  const known=new Set(catalog.map(i=>`${i.id}/${i.action}/${i.direction}`));
  const unknown=review.actions.filter(i=>!known.has(`${i.character}/${i.action}/${i.direction}`));
  return {requested,unknown};
}

export function installGeometryCapture({ widths }) {
  const game = document.getElementById('game').getContext('2d');
  window.__snGeo = []; window.__snLegacy = []; window.__snMuzzleDraws = []; window.__snLaserStrokes = []; window.__snLaserFills = []; window.__snCompositions = [];
  const off = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1).getContext('2d') : null;
  const sources=new WeakMap();let nextSource=0;
  const sourceToken=source=>{if(!sources.has(source))sources.set(source,'source-'+(++nextSource));return sources.get(source);};
  const paths=new WeakMap(),matrixOf=c=>{const m=c.getTransform();return [m.a,m.b,m.c,m.d,m.e,m.f];};
  for (const p of new Set([Object.getPrototypeOf(game), off && Object.getPrototypeOf(off)].filter(Boolean))) {
    // Current paths survive save/restore. Record transforms at command time,
    // not at stroke time: Canvas permits changing the CTM between the two.
    for(const name of ['beginPath','moveTo','lineTo','closePath','arc','arcTo','ellipse','rect','roundRect','quadraticCurveTo','bezierCurveTo']){
      const originalPath=p[name];if(typeof originalPath!=='function')continue;
      p[name]=function(...args){
        if(name==='beginPath')paths.set(this,[]);
        else {const path=paths.get(this)||[];path.push({op:name,args:[...args],matrix:matrixOf(this)});paths.set(this,path);}
        return originalPath.apply(this,args);
      };
    }
    const originalStroke=p.stroke;
    if(typeof originalStroke==='function')p.stroke=function(...args){
      const f=window.__app?.st?.f?.[0],color=String(this.strokeStyle).toLowerCase().replace(/\s/g,''),width=Number(this.lineWidth);
      if(f?.ch?.id==='dney'&&f.state==='attack'&&f.moveKey==='SA3'&&([16,8,3].includes(width)||['rgba(255,28,50,0.22)','rgba(255,28,50,.22)','#ff3045','#fff8ee'].includes(color))){
        window.__snLaserStrokes.push({path:(paths.get(this)||[]).map(op=>({...op,args:[...op.args],matrix:[...op.matrix]})),opaquePath:args.length>0,
          color,width,cap:this.lineCap,alpha:this.globalAlpha??1,compositeOperation:this.globalCompositeOperation??'source-over',matrix:matrixOf(this),layer:this===game?null:this.canvas});
      }
      return originalStroke.apply(this,args);
    };
    for(const name of ['fill','fillRect']){
      const originalFill=p[name];if(typeof originalFill!=='function')continue;
      p[name]=function(...args){
        const f=window.__app?.st?.f?.[0];
        if(f?.ch?.id==='dney'&&f.state==='attack'&&f.moveKey==='SA3'){
          let path=(paths.get(this)||[]).map(op=>({...op,args:[...op.args],matrix:[...op.matrix]}));
          if(name==='fillRect'){const [x,y,w,h]=args,matrix=matrixOf(this);path=[{op:'moveTo',args:[x,y],matrix},{op:'lineTo',args:[x+w,y],matrix},{op:'lineTo',args:[x+w,y+h],matrix},{op:'lineTo',args:[x,y+h],matrix},{op:'closePath',args:[],matrix}];}
          window.__snLaserFills.push({path,opaquePath:name==='fill'&&args.length>0&&typeof args[0]!=='string',fillRule:typeof args[0]==='string'?args[0]:'nonzero',
            color:String(this.fillStyle).toLowerCase().replace(/\s/g,''),alpha:this.globalAlpha??1,compositeOperation:this.globalCompositeOperation??'source-over',matrix:matrixOf(this),layer:this===game?null:this.canvas});
        }
        return originalFill.apply(this,args);
      };
    }
    const original = p.drawImage;
    p.drawImage = function (...a) {
      const m = this.getTransform(), matrix = [m.a, m.b, m.c, m.d, m.e, m.f];
      window.__snCompositions.push({ source: a[0], target:this===game?null:this.canvas, args: a.slice(1), matrix, alpha:this.globalAlpha??1 });
      if (a.length === 9 && a[3] === 768 && a[4] === 768 && (a[0].width || a[0].naturalWidth) === 9216 && widths.some(w => Math.abs(a[7] - w) < .001)) {
        window.__snGeo.push({ sourceToken:sourceToken(a[0]), index: a[1] / a[3], sourceX: a[1], sourceWidth: 9216,
          dest: a.slice(5), matrix, layer: this === game ? null : this.canvas });
      }
      if(a.length===9&&Math.abs(a[7]-240)<.001&&Math.abs(a[8]-200)<.001)window.__snMuzzleDraws.push({index:a[1]/a[3],sourceX:a[1],sourceWidth:a[0].width||a[0].naturalWidth,dest:a.slice(5),matrix,layer:this===game?null:this.canvas});
      if(a.length===9){
        const sw=a[0].width||a[0].naturalWidth,sh=a[0].height||a[0].naturalHeight,cell=sh;
        // CELL=768 is the destination guide; decoded legacy sources can be512.
        // Identify the actual four-cell atlas or one-cell poster AND the body
        // foot-anchored destination. A same-sized FX atlas is not body proof.
        const bodyDestination=a[7]>0&&Math.abs(a[7]-a[8])<.001&&Math.abs(a[5]+a[7]/2)<.001&&Math.abs(a[6]+a[8]*700/768)<.001;
        const knownCell=cell===512||cell===768,atlas=knownCell&&sw===cell*4&&a[3]===cell&&a[4]===cell&&a[2]===0&&Number.isInteger(a[1]/cell)&&a[1]>=0&&a[1]<sw;
        const poster=knownCell&&sw===cell&&a[1]===0&&a[2]===0&&a[3]===a[4]&&(a[3]===cell||a[3]===768);
        if(bodyDestination&&(atlas||poster)){
          const visibleSource={x:Math.max(0,a[1]),y:Math.max(0,a[2]),width:Math.max(0,Math.min(sw,a[1]+a[3])-Math.max(0,a[1])),height:Math.max(0,Math.min(sh,a[2]+a[4])-Math.max(0,a[2]))};
          if(visibleSource.width>0&&visibleSource.height>0)window.__snLegacy.push({sourceToken:sourceToken(a[0]),index:poster?0:a[1]/cell,sourceX:a[1],sourceWidth:sw,sourceHeight:sh,sourceCell:cell,sourceRect:a.slice(1,5),visibleSource,captureKind:poster?'legacy-poster':'legacy-four-cell-atlas',dest:a.slice(5),matrix,layer:this===game?null:this.canvas});
        }
      }
      return original.apply(this, a);
    };
  }
  window.__snCapture = () => {
    const a = window.__app, st = a.st, f = st.f[0], o = st.f[1];
    const transform = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
    const multiply=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
    const viewScale={x:game.canvas.width/(a.camera?.viewportWidth||1920),y:game.canvas.height/1080};
    if(!(viewScale.x>0&&viewScale.y>0))throw Error('Invalid captured canvas backing dimensions');
    const cameraView={zoom:a.camera?.zoom??1,offsetY:a.camera?.offsetY??0};
    if(!(cameraView.zoom>0&&Number.isFinite(cameraView.offsetY)))throw Error('Invalid captured camera transform');
    // Undo backing resolution AND presentation zoom. Roots, landmarks and
    // laser widths below remain in the same physical units as the core oracle.
    const normalize=m=>[m[0]/viewScale.x/cameraView.zoom,m[1]/viewScale.y/cameraView.zoom,
      m[2]/viewScale.x/cameraView.zoom,m[3]/viewScale.y/cameraView.zoom,
      m[4]/viewScale.x/cameraView.zoom,(m[5]/viewScale.y-cameraView.offsetY)/cameraView.zoom];
    const resolve=(layer,matrix,alpha=1,visited=new Set())=>{
      if(!layer)return {matrix,alpha,composited:alpha>0,reachesGame:true};
      if(visited.has(layer))return {matrix,alpha:0,composited:false};
      const nextVisited=new Set(visited);nextVisited.add(layer);
      let invisible;
      for(const comp of window.__snCompositions.filter(c=>c.source===layer)){
        const b=comp.args,[sx,sy,sw,sh,dx,dy,dw,dh]=b.length===8?b:[0,0,layer.width,layer.height,b[0],b[1],b[2]??layer.width,b[3]??layer.height];
        if(!(sw>0&&sh>0))continue;
        const mapped=multiply(comp.matrix,multiply([dw/sw,0,0,dh/sh,dx-sx*dw/sw,dy-sy*dh/sh],matrix));
        const resolved=resolve(comp.target,mapped,alpha*comp.alpha,nextVisited);if(resolved.composited)return resolved;if(resolved.reachesGame)invisible??=resolved;
      }
      return invisible??{matrix,alpha:0,composited:false,reachesGame:false};
    };
    const project = d => {
      const resolved=resolve(d.layer,d.matrix,d.alpha??1),matrixWorld=normalize(resolved.matrix),rootBacking=transform(resolved.matrix,0,0),root=transform(matrixWorld,0,0);
      const result={...d,matrixWorld,root,rootBacking,viewScale,effectiveAlpha:resolved.alpha,layer:d.layer?'offscreen-or-layer':'game',composited:resolved.composited};
      if(d.path)result.path=d.path.map(op=>{const point=resolve(d.layer,op.matrix,d.alpha??1);return {...op,matrixWorld:normalize(point.matrix),world:op.args.length>=2?transform(normalize(point.matrix),op.args[0],op.args[1]):null};});
      return result;
    };
    const geometry=window.__snGeo.map(project),legacy=window.__snLegacy.map(project);
    // Reduce only serialized/transported laser output. The association is
    // identical to actorBodyDraws; an active shifted envelope remains absent
    // and therefore fails, rather than being accepted via unrelated HUD fills.
    const renderShake=(Number(a.fx.shake)||0)/cameraView.zoom;
    const actorRoot={x:f.x-a.cam,y:930-f.y},rootMargin=renderShake+.05;
    const belongsToActor=d=>Math.abs(d.root.x-actorRoot.x)<=rootMargin&&Math.abs(d.root.y-actorRoot.y)<=rootMargin;
    const laserStrokes=window.__snLaserStrokes.map(project).filter(belongsToActor),laserFills=window.__snLaserFills.map(project).filter(belongsToActor);
    const shared = window.__snDraws.filter(d => d.sourceWidth === 9216).map(d => ({ index: d.index, width: d.width, height: d.height,
      layer: d.layer ? 'offscreen-or-layer' : 'game', composited: !d.layer || window.__snLayers.has(d.layer) }));
    return { frame: st.frame, appFrame: a.frame, phase: st.phase, face: f.face, state: f.state, sf: f.sf,
      hitstop: f.hitstop, moveKey: f.moveKey, hp: st.f.map(x => x.hp), defenderState: o.state, defenderSf: o.sf,
      defenderHitstop: o.hitstop, defenderFace: o.face, input: st.f.map(x => ({ ...x.buf.cur })),
      actorGinga: f.ginga, actorSuper: f.super, resources: { ...f.res }, ginga: o.ginga, position: st.f.map(x => ({ x: x.x, y: x.y })), camera: a.cam, cameraView, canvasBacking:{width:game.canvas.width,height:game.canvas.height}, renderShake, renderShakeLogical:Number(a.fx.shake)||0,drawnSprite:window.__spritePresentationStatus?.(f),
      events: st.events.map(e => ({ ...e })), geometry, legacy, shared, muzzleDraws:window.__snMuzzleDraws.map(project),laserStrokes,laserFills,
      presentationFx:a.fx.parts.filter(p=>p.nativeMuzzle||['spark','ring','line'].includes(p.k)||p.name==='impacto').map(p=>({k:p.k,id:p.id,name:p.name,x:p.x,y:p.y,t:p.t,nativeMuzzle:p.nativeMuzzle?{...p.nativeMuzzle}:undefined})),
      core:{phase:st.phase,freeze:st.freeze,
        fighters:st.f.map(v=>({state:v.state,sf:v.sf,moveKey:v.moveKey,face:v.face,x:v.x,y:v.y,vx:v.vx,vy:v.vy,
          hp:v.hp,ginga:v.ginga,super:v.super,hitstop:v.hitstop,holdT:v.holdT,mashLoops:v.mashLoops,
          res:{...v.res},connected:v.connected,armorLeft:v.armorLeft,throwDir:v.throwDir})),
        entities:st.ents.map(e=>({id:e.id,owner:e.owner,kind:e.kind,behavior:e.behavior,x:e.x,y:e.y,vx:e.vx,vy:e.vy,
          age:e.age,life:e.life,delay:e.delay,hitCD:e.hitCD,hitsLeft:e.hitsLeft,moveKey:e.moveKey})),
        events:st.events.map(e=>({...e}))}};
  };
  window.__snTick = () => {
    const a = window.__app, f = a.st.f[0], o = a.st.f[1];
    const before = { state: f.state, sf: f.sf, hitstop: f.hitstop, defenderSf: o.sf, defenderHitstop: o.hitstop };
    a.tick(); window.__snDraws = []; window.__snLayers.clear(); window.__snGeo = []; window.__snLegacy = []; window.__snMuzzleDraws = []; window.__snLaserStrokes = []; window.__snLaserFills = []; window.__snCompositions = [];
    a.render(); return { before, ...window.__snCapture() };
  };
}

async function enterTraining(page, hero, mobile) {
  const click = id => mobile ? page.locator(`[data-action="${id}"]`).tap() : page.locator(`[data-action="${id}"]`).click();
  await click('training');
  const index = await page.evaluate(id => window.__roster.HEROES.findIndex(h => h.id === id), hero);
  await click('pick-' + index); await click('confirm-selection');
  await page.waitForFunction(() => __app.screen === 'selectFoe');
  const rival = await page.evaluate(() => __app.foes.findIndex(h => h?.id === 'trunks'));
  assert.ok(rival >= 0); await click('pick-' + rival); await click('confirm-selection');
  await page.waitForFunction(() => __app.screen === 'selectStage');
  await click('stage-belem'); await click('confirm-stage');
  await page.waitForFunction(() => __app.screen === 'fight' && __app.st.phase === 'fight');
  await page.evaluate(() => cancelAnimationFrame(__app.raf));
}

async function startAttackFixture(page, id, face, gap, block = false, setup = {}) {
  return page.evaluate(({ id, face, gap, block, setup, boxes }) => {
    const a = __app; cancelAnimationFrame(a.raf); a.mode = 'training'; a.autoplay = null;
    a.hero = __roster.HEROES.findIndex(h => h.id === id); a.foe = __roster.HEROES.find(h => h.id === 'trunks');
    a.dummy = 0; a.boxes = boxes;
    // Explicit deterministic seed fixture, limited to synchronous match creation.
    // Date.now is immediately restored; no combat state/SF is assigned.
    const priorClock=Date.now,seed=setup.seed??73;
    try{Date.now=()=>seed-1;a.startFight();}finally{Date.now=priorClock;}
    a.st.training = false; a.p1brain = null;
    a.render();
    for (let i = 0; i < 130 && a.st.phase === 'intro'; i++) a.tick();
    if (a.st.phase !== 'fight') throw Error('Intro did not enter fight.');
    // Let the real fifty-frame LUTEM overlay expire before photographing the
    // action. Never delete FX or advance an attack by assigning its SF.
    for (let i = 0; i < 60; i++) a.tick();
    // Settle the facing before warming guard. Teleporting across the rival
    // after holding back would manufacture a direction sequence/backdash.
    a.st.f[0].x = 1200; a.st.f[1].x = 1200 + face * gap; a.tick();
    a.dummy = block ? 1 : 0;
    if (block) for (let i = 0; i < 8; i++) a.tick();
    if(setup.super!=null)a.st.f[0].super=setup.super;
    if(setup.ammo!=null){a.st.f[0].res.ammo=setup.ammo;a.st.f[0].res.auto=0;}
    if(setup.dog!=null)a.st.f[0].res.dog=setup.dog;
    a.render();
    return { hp: a.st.f.map(f => f.hp), ginga: a.st.f[1].ginga, training: a.st.training, face: a.st.f[0].face,seed:setup.seed??73 };
  }, { id, face, gap, block, setup, boxes:browserBoxes() });
}

const INPUT_CODES = { L:'j', M:'k', H:'l', S:'i', G:'u', T:'o', X:'p' };
const browserInputs = new WeakMap();
async function applyBrowserInput(page, raw, mobile) {
  let state = browserInputs.get(page);
  if (!state) { state = { keys: new Set(), touch: null, held: false, signature: '' }; browserInputs.set(page, state); }
  const signature = JSON.stringify(raw);
  if (signature === state.signature) return;
  if (!mobile) {
    const wanted = new Set(Object.entries(INPUT_CODES).filter(([key]) => raw[key]).map(([,code]) => code));
    if (raw.x) wanted.add(raw.x < 0 ? 'ArrowLeft' : 'ArrowRight');
    if (raw.y) wanted.add(raw.y < 0 ? 'ArrowDown' : 'ArrowUp');
    for (const key of state.keys) if (!wanted.has(key)) await page.keyboard.up(key);
    for (const key of wanted) if (!state.keys.has(key)) await page.keyboard.down(key);
    state.keys = wanted;
  } else {
    state.touch ??= await page.context().newCDPSession(page);
    if (state.held) { await state.touch.send('Input.dispatchTouchEvent', { type:'touchEnd',touchPoints:[] }); state.held=false; }
    const points=[];
    if (raw.x || raw.y) {
      const b=await page.locator('#dpad').boundingBox(); assert.ok(b,'dpad must be visible');
      const length=Math.hypot(raw.x,raw.y);
      points.push({id:1,x:b.x+b.width/2+(raw.x/length)*b.width*.32,y:b.y+b.height/2-(raw.y/length)*b.height*.32});
    }
    for (const [key] of Object.entries(INPUT_CODES)) if (raw[key]) {
      const b=await page.locator(`#btns [data-k="${key}"]`).boundingBox(); assert.ok(b,`${key} touch button must be visible`);
      points.push({id:points.length+2,x:b.x+b.width/2,y:b.y+b.height/2});
    }
    if (points.length) { await state.touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points}); state.held=true; }
  }
  state.signature=signature;
}

async function enterAttackRecipe(page, recipe, mobile, releasedInput = logicalInput()) {
  const trace=[];
  for (const op of recipe.steps) {
    await applyBrowserInput(page,op.input,mobile);
    if(op.until==='air') {
      for(let n=0;n<op.maxTicks;n++) { if(await page.evaluate(()=>__app.st.f[0].state==='air'))break; trace.push(await page.evaluate(()=>__snTick())); }
      assert.equal(await page.evaluate(()=>__app.st.f[0].state),'air');
    } else for(let n=0;n<op.ticks;n++)trace.push(await page.evaluate(()=>__snTick()));
  }
  await applyBrowserInput(page,releasedInput,mobile);
  const expectedKey=Object.hasOwn(recipe,'expectedKey')?recipe.expectedKey:recipe.key;
  assert.equal(trace.at(-1).moveKey,expectedKey,'normal UI input must select the intended move');
  if(expectedKey===recipe.key){const start=trace.flatMap(row=>row.events).find(e=>e.t==='move'&&e.side===0&&e.key===expectedKey);assert.ok(start,'UI recipe must emit its real move event');assert.equal(start.turbo,!!recipe.turbo,'UI recipe must preserve the requested turbo variant');}
  return trace;
}

export async function runAuthoredAttacksBrowser() {
  const arg=(name,fallback)=>process.argv.find(v=>v.startsWith(`--${name}=`))?.slice(name.length+3)??fallback;
  const out=arg('out',''); assert.ok(out,'Pass --out=<exclusive evidence directory>.');
  const onlyHeld=arg('only-held','no')==='yes';
  const heroes=arg('heroes',ATTACK_HEROES.join(',')).split(','),keys=arg('moves',onlyHeld?'':FIRST_NORMALS.join(',')).split(',').filter(Boolean);
  const facings=arg('facings','right,left').split(','),views=arg('viewports','desktop,mobile').split(',');
  assert.ok(onlyHeld||keys.every(k=>[...FIRST_NORMALS,'3H'].includes(k)),'Outcome mode is scoped to ground normals; use only-held for explicitly approved low endpoints.');
  const requested=(onlyHeld?lowHoldBindings():attackCatalog()).filter(r=>heroes.includes(r.id)&&(!keys.length||keys.includes(r.key))&&facings.includes(r.direction)&&(onlyHeld||!r.turbo));
  const plan=requested.filter(r=>r.optInNow),pending=requested.filter(r=>!r.optInNow).map(r=>({id:r.id,action:r.action,direction:r.direction}));
  assert.ok(plan.length,'No approved opt-in action was published for this selection. No Chrome was launched.');
  if(arg('require-all','no')==='yes')assert.equal(pending.length,0,'Requested bindings remain unpublished.');
  await mkdir(out,{recursive:true});
  const hash=b=>createHash('sha256').update(b).digest('hex');
  const report={startedAt:new Date().toISOString(),fixtureSeed:73,executionMode:arg('only-held','no')==='yes'?'held-only':arg('only-cold','no')==='yes'?'cold-only':'outcomes-and-probes',scope:onlyHeld?'published endPosture=crouch native endpoints only':'published opt-in ground normals only',browser:null,
    boxes:browserBoxes(),sourceHash:hash(await readFile(new URL(import.meta.url))),htmlHash:hash(await readFile(new URL('../dist/salvadores-nacionais.html',import.meta.url))),
    plan,pendingBindings:pending,completeRequestedSelection:pending.length===0,warmups:[],cases:[],heldCrouch:[],coldCrouch:[],skippedRenderCrouch:[],limitations:[],errors:[],requestFailures:[],failures:[]};
  const save=()=>writeFile(out+'/result.json',JSON.stringify(report,null,2)+'\n');
  const {chromium}=await import('playwright-core');
  const browser=await chromium.launch({executablePath:arg('chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless:true});
  report.browser=browser.version();monitorBrowserLifecycle(browser,report);
  try {
    for(const view of views) {
      const mobile=view==='mobile';assert.ok(mobile||view==='desktop');
      const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
      const page=await context.newPage();page.setDefaultTimeout(120000);
        page.on('crash',()=>report.browserEvents?.push({at:new Date().toISOString(),event:'page-crash',url:page.url()}));
        page.on('close',()=>report.browserEvents?.push({at:new Date().toISOString(),event:'page-close',url:page.url()}));
      page.on('pageerror',e=>report.errors.push({view,message:e.message}));
      page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))report.errors.push({view,status:r.status(),url:r.url()});});
      page.on('requestfailed',r=>report.requestFailures.push({view,url:r.url(),error:r.failure()?.errorText}));
      await page.goto(arg('base','http://127.0.0.1:8871')+'/dist/salvadores-nacionais.html?boxes='+Number(browserBoxes())+(mobile?'&touch=1':''),{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
      await enterTraining(page,plan[0].id,mobile);
      const widths=[...new Set(plan.map(p=>HERO_ART_ACTIONS[p.id][p.action][p.direction].runtimeScale*768))];
      await page.evaluate(installSpriteDrawCapture,{drawsKey:'__snDraws',compositesKey:'__snLayers',renderWidths:widths,cellSize:768});
      await page.evaluate(installGeometryCapture,{widths});
      let currentHero='';
      if(arg('only-cold','no')!=='yes')for(const item of plan) {
        const meta=HERO_ART_ACTIONS[item.id][item.action][item.direction],move=item.turbo?ALL[item.id].moves[item.key].turbo:ALL[item.id].moves[item.key],recipe=attackRecipe(item.id,item.key,item.face,item.turbo);
        if(currentHero!==item.id) {
          await page.evaluate(id=>{const a=__app;cancelAnimationFrame(a.raf);a.mode='training';a.autoplay=null;a.hero=__roster.HEROES.findIndex(h=>h.id===id);a.foe=__roster.HEROES.find(h=>h.id==='trunks');a.enterVs();a.render();},item.id);
          await page.waitForFunction(()=>{__app.render();return __app.vsReady&&__app.arenaWarm;});currentHero=item.id;
        }
        // Decode by a real input-driven warm-up, then discard that match. A late
        // decode must never be accepted as authored art during its legacy episode.
        await startAttackFixture(page,item.id,item.face,1000,false);
        const warm=await enterAttackRecipe(page,recipe,mobile);
        await page.waitForFunction(({pack,action})=>{__app.render();const s=__spriteLoadStatus(pack)[action];if(s==='failed')throw Error(`Failed native body ${pack}/${action}`);return s==='decoded';},{pack:meta.pack,action:item.action});
        report.warmups.push({view,id:item.id,action:item.action,direction:item.direction,triggeredKey:warm.at(-1).moveKey,discardedMatch:true});
        const scenes=[{kind:'hit',expected:'hit',gap:180},{kind:'block',expected:'block',gap:180},{kind:'whiff',expected:'whiff',gap:1000}];
        if(item.id==='dney'&&['5M','6M'].includes(item.key)&&arg('range','yes')==='yes'){
          const boundary=normalReachProbe(item.id,item.key);
          scenes.push({kind:'range-in',expected:'hit',gap:boundary-.5},{kind:'range-out',expected:'whiff',gap:boundary+.5});
        }
        if(arg('only-held','no')!=='yes')for(const {kind,expected,gap} of scenes) {
          const label=`${view}-${item.id}-${item.key}-${item.direction}-${kind}`;
          const initial=await startAttackFixture(page,item.id,item.face,gap,expected==='block');
          assert.equal(initial.training,false);
          const trace=await enterAttackRecipe(page,recipe,mobile),captured=new Set();
          for(let n=0;n<move.total+120;n++) {
            const row=await page.evaluate(()=>__snTick());trace.push(row);
            const first=move.hits[0].from,last=move.hits.at(-1).to;
            if((row.sf===first||row.sf===last||row.sf===last+1)&&row.state==='attack'&&!captured.has(row.sf)){
              captured.add(row.sf);await page.screenshot({path:`${out}/${label}-sf${row.sf}.png`});
            }
            if(row.state==='idle')break;
          }
          const evidence={view,id:item.id,key:item.key,turbo:item.turbo,action:item.action,direction:item.direction,kind,expected,gap,initial,trace,assertionsPassed:false};report.cases.push(evidence);await save();
          assert.equal(trace.at(-1).state,'idle',label+' recovery');
          const attackRows=trace.filter(r=>r.state==='attack'&&r.moveKey===item.key),seenSF=attackRows.map(r=>r.sf);
          assert.equal(meta.timeline.sfToDrawing.length,move.total,label+' map must use the actual JS duration');
          for(const row of trace) {
            if(row.before.hitstop>0)assert.equal(row.sf,row.before.sf,label+' hitstop SF');
            if(row.before.defenderHitstop>0)assert.equal(row.defenderSf,row.before.defenderSf,label+' defender hitstop SF');
          }
          for(const row of attackRows) {
            assert.ok(row.geometry.length&&row.shared.length,label+` SF${row.sf} lacks actual native body`);
            for(const draw of row.geometry){assert.ok(draw.composited);assert.equal(draw.index,meta.timeline.sfToDrawing[row.sf]);assert.ok(Math.abs(draw.dest[2]-meta.runtimeScale*768)<.001);}
            assert.ok(row.shared.every(d=>d.composited));
          }
          const coverage=timelineCoverage(meta.timeline,seenSF);evidence.coverage=coverage;assert.deepEqual(coverage.invalidSF,[]);
          if(coverage.missing.length)report.limitations.push({view,id:item.id,action:item.action,direction:item.direction,kind,missingDrawings:coverage.missing,reason:'Not observed on this real core path; no SF was fabricated to force twelve.'});
          const events=trace.flatMap(r=>r.events.map(e=>({...e,sf:r.sf}))),contacts=events.filter(e=>['hit','block','perfect'].includes(e.t));
          assert.equal(events.filter(e=>e.t==='move'&&e.side===0&&e.key===item.key).length,1);
          assert.equal(contacts.length,expected==='whiff'?0:1,label+' contact count');
          if(expected!=='whiff'){assert.equal(contacts[0].t,expected);assert.ok(move.hits.some(h=>contacts[0].sf>=h.from&&contacts[0].sf<=h.to));}
          if(expected==='hit'){assert.equal(contacts[0].dmg,move.hits[0].dmg);assert.equal(initial.hp[1]-trace.at(-1).hp[1],move.hits[0].dmg);}else assert.equal(initial.hp[1],trace.at(-1).hp[1]);
          if(arg('oracle','no')==='yes'){
            const oracle=coreAttackOracle({id:item.id,key:item.key,face:item.face,turbo:item.turbo,gap,block:expected==='block',followTicks:trace.length-1});
            assert.equal(oracle.trace.length,trace.length);
            for(let n=0;n<trace.length;n++)assert.deepEqual(JSON.parse(JSON.stringify(trace[n].core)),JSON.parse(JSON.stringify(oracle.trace[n])),label+` core oracle tick${n}`);
            evidence.coreOracleComparedTicks=trace.length;
          }
          evidence.assertionsPassed=true;await save();console.log('PASS',label);
        }
        if((onlyHeld||['2L','2M','2H'].includes(item.key))&&arg('hold-down','yes')==='yes'){
          const label=`${view}-${item.id}-${item.key}${item.turbo?'-turbo':''}-${item.direction}-hold-down`;
          await startAttackFixture(page,item.id,item.face,1000,false);
          const freshPosture=await warmFreshCrouch(page,item,mobile),{fresh,before}=freshPosture;
          await page.screenshot({path:`${out}/${label}-before.png`});
          const trace=await enterAttackRecipe(page,recipe,mobile,logicalInput({y:-1}));
          for(let n=0;n<move.total+100;n++){
            const row=await page.evaluate(()=>__snTick());trace.push(row);
            if(row.state==='attack'&&row.sf===move.total-1)await page.screenshot({path:`${out}/${label}-last-attack.png`});
            if(row.state==='crouch')break;
          }
          assert.equal(trace.at(-1).state,'crouch');assert.equal(trace.at(-1).input[0].y,-1);
          await page.screenshot({path:`${out}/${label}-return-sf0.png`});
          const crouch=[trace.at(-1)];for(let n=0;n<8;n++){
            const row=await page.evaluate(()=>__snTick());crouch.push(row);
            if([2,4,8].includes(row.sf))await page.screenshot({path:`${out}/${label}-return-sf${row.sf}.png`});
          }
          await applyBrowserInput(page,logicalInput(),mobile);
          const released=await page.evaluate(()=>__snTick());assert.equal(released.state,'idle');assert.equal(released.input[0].y,0);
          // Alternate into one more low attack with the direction released after its pulse.
          const alternate=await enterAttackRecipe(page,recipe,mobile);
          for(let n=0;n<move.total+100;n++){const row=await page.evaluate(()=>__snTick());alternate.push(row);if(row.state==='idle')break;}
          assert.equal(alternate.at(-1).state,'idle');
          const reference=[...trace].reverse().find(r=>r.state==='attack'&&r.moveKey===item.key);
          const expectedNative=meta.timeline.endPosture==='crouch'?assertNativeCrouchHold(crouch,reference,meta,label):null;
          if(expectedNative==null)report.limitations.push({label,reason:'No approved endPosture=crouch; held-state/input passed but low-cell visual continuation is not certified.'});
          report.heldCrouch.push({view,id:item.id,key:item.key,turbo:item.turbo,action:item.action,direction:item.direction,freshPosture,fresh,before,trace,crouch,released,alternate,
            expectedNative,beforeLegacy:actorLegacy(before),returnNative:crouch.map(row=>({sf:row.sf,draws:actorBodyDraws(row)})),
            note:'Core crouch SF restarts at zero; hold must keep the source texture, declared endpoint, local rectangle and facing of its native action. No SF was assigned.'});
          await save();console.log('PASS composed held/released',label);
          await startAttackFixture(page,item.id,item.face,1000,false);
          const skipTrace=await enterAttackRecipe(page,recipe,mobile,logicalInput({y:-1}));
          while(skipTrace.at(-1).sf<move.total-3)skipTrace.push(await page.evaluate(()=>__snTick()));
          const previous=skipTrace.at(-1);
          const skipped=await page.evaluate(()=>{for(let n=0;n<3;n++)__app.tick();__snDraws=[];__snLayers.clear();__snGeo=[];__snLegacy=[];__snCompositions=[];__snLaserStrokes=[];__snLaserFills=[];__app.render();return __snCapture();});
          report.skippedRenderCrouch.push({view,id:item.id,key:item.key,turbo:item.turbo,action:item.action,direction:item.direction,previous,simulationTicksWithoutRender:3,after:skipped});await save();
          assert.equal(skipped.state,'crouch');assert.equal(skipped.sf,0);if(meta.timeline.endPosture==='crouch')assertNativeCrouchHold([skipped],previous,meta,label+' three ticks per render');
          await applyBrowserInput(page,logicalInput(),mobile);await page.evaluate(()=>__snTick());
        }
      }
      await context.close();
      // A genuinely fresh page proves the first legacy episode cannot promote
      // late, then a new owner selects native and keeps its low endpoint. No SF writes.
      if(arg('cold','yes')==='yes')for(const item of plan.filter(i=>HERO_ART_ACTIONS[i.id][i.action][i.direction].timeline.endPosture==='crouch')) {
        const cold=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
        const p=await cold.newPage();p.setDefaultTimeout(120000);
        p.on('pageerror',e=>report.errors.push({view,cold:true,message:e.message}));
        p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))report.errors.push({view,cold:true,status:r.status(),url:r.url()});});
        p.on('requestfailed',r=>report.requestFailures.push({view,cold:true,url:r.url(),error:r.failure()?.errorText}));
        try {
          await p.goto(arg('base','http://127.0.0.1:8871')+'/dist/salvadores-nacionais.html?boxes='+Number(browserBoxes())+(mobile?'&touch=1':''),{waitUntil:'domcontentloaded'});
          await p.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
          await enterTraining(p,item.id,mobile);
          await p.evaluate(installSpriteDrawCapture,{drawsKey:'__snDraws',compositesKey:'__snLayers',renderWidths:widths,cellSize:768});
          await p.evaluate(installGeometryCapture,{widths});
          await startAttackFixture(p,item.id,item.face,1000,false);
          const beforeStatus=await p.evaluate(id=>__spriteLoadStatus(id).agachar,item.id);
          const nativeStatusBefore=await p.evaluate(({pack,action})=>__spriteLoadStatus(pack)[action],{pack:HERO_ART_ACTIONS[item.id][item.action][item.direction].pack,action:item.action});assert.notEqual(nativeStatusBefore,'decoded','Cold native episode must begin undecoded');
          const move=item.turbo?ALL[item.id].moves[item.key].turbo:ALL[item.id].moves[item.key],recipe=attackRecipe(item.id,item.key,item.face,item.turbo);
          const trace=await enterAttackRecipe(p,recipe,mobile,logicalInput({y:-1}));
          // Decode the requested body at its real input-created SF0, then
          // render the same owner to reject a late legacy-to-native upgrade.
          // C2 may legitimately warm legacy crouch through its down input.
          const decodeStarted=Date.now(),meta=HERO_ART_ACTIONS[item.id][item.action][item.direction];
          await p.waitForFunction(({pack,action})=>__spriteLoadStatus(pack)[action]==='decoded',{pack:meta.pack,action:item.action});
          const nativeDecodeWaitMs=Date.now()-decodeStarted;
          const statusBeforeNativeDraw=await p.evaluate(id=>__spriteLoadStatus(id).agachar,item.id);
          const lateSameOwner=await p.evaluate(()=>{__snDraws=[];__snLayers.clear();__snGeo=[];__snLegacy=[];__snCompositions=[];__snLaserStrokes=[];__snLaserFills=[];__app.render();return __snCapture();});assert.equal(actorBodyDraws(lateSameOwner).length,0,'Decoded source must not promote a legacy attack episode late');
          // Discard the fallback-latched owner; only a new fighter episode can
          // select the now decoded native strip. No SF/state assignment.
          await applyBrowserInput(p,logicalInput(),mobile);
          await startAttackFixture(p,item.id,item.face,1000,false);
          const selectedTrace=await enterAttackRecipe(p,recipe,mobile,logicalInput({y:-1}));
          trace.splice(0,trace.length,...selectedTrace);
          const nativeFirst=await p.evaluate(()=>{__snDraws=[];__snLayers.clear();__snGeo=[];__snLegacy=[];__snCompositions=[];__snLaserStrokes=[];__snLaserFills=[];__app.render();return __snCapture();});trace.push(nativeFirst);
          assert.equal(nativeFirst.sf,0);assert.ok(nativeFirst.geometry.length,'First selected native draw must really occur');
          for(let n=0;n<move.total+100;n++){
            await new Promise(resolve=>setTimeout(resolve,17));
            const row=await p.evaluate(()=>__snTick());trace.push(row);if(row.state==='crouch')break;
          }
          const record={view,id:item.id,key:item.key,turbo:item.turbo,action:item.action,direction:item.direction,beforeStatus,nativeStatusBefore,statusBeforeNativeDraw,lateSameOwner,nativeDecodeWaitMs,simulationHeldAtRealSF0ForNativeDecode:true,discardedFallbackOwner:true,trace,pacingMs:17,explicitLegacyWarmup:false};report.coldCrouch.push(record);await save();
          assert.equal(trace.at(-1).state,'crouch');assert.equal(trace.at(-1).sf,0);
          assert.ok(trace.some(r=>r.state==='attack'&&r.sf>=move.total-2&&r.geometry.length),'Cold probe must actually draw native final recovery');
          record.expectedNative=assertNativeCrouchHold([trace.at(-1)],[...trace].reverse().find(r=>r.state==='attack'),meta,'cold native endpoint');
          record.afterStatus=await p.evaluate(id=>__spriteLoadStatus(id).agachar,item.id);
          await p.screenshot({path:`${out}/${view}-${item.id}-${item.key}${item.turbo?'-turbo':''}-${item.direction}-cold-return-sf0.png`});await save();
          console.log('PASS cold native endpoint',view,item.id,item.key,item.direction);
        } finally {await cold.close();}
      }
    }
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.requestFailures.filter(r=>r.error!=='net::ERR_ABORTED'),[]);
    report.passed=true;console.log(`PASS scoped: ${report.cases.length} outcomes, ${report.heldCrouch.length} held, ${report.skippedRenderCrouch.length} skipped-render, ${report.coldCrouch.length} cold; ${plan.length} published bindings; ${pending.length} unpublished bindings are NOT validated.`);
  } catch(e) {report.passed=false;report.failures.push({message:e.message,stack:e.stack});console.error(e);process.exitCode=1;}
  finally {
    report.finishedAt=new Date().toISOString();report.htmlHashAtEnd=hash(await readFile(new URL('../dist/salvadores-nacionais.html',import.meta.url)));
    if(report.htmlHashAtEnd!==report.htmlHash){report.passed=false;report.failures.push({message:'HTML changed during execution; mixed-build results are not accepted.'});process.exitCode=1;}
    report.closingBrowser=true;await browser.close();assertBrowserLifecycle(report);await save();
  }
}

/** Incremental family runner: exact core trace is the mechanics oracle only.
 * Throw tech, adversary armor pressure, cancels and mash need dedicated scenes;
 * their absence must never be hidden by a passing basic family episode.
 */
export async function runAuthoredFamiliesBrowser() {
  const arg=(name,fallback)=>process.argv.find(v=>v.startsWith(`--${name}=`))?.slice(name.length+3)??fallback;
  const out=arg('out','');assert.ok(out,'Pass an exclusive evidence directory.');
  const heroes=arg('heroes',ATTACK_HEROES.join(',')).split(','),keys=arg('moves','').split(',').filter(Boolean);
  const faces=arg('facings','right,left').split(','),variants=arg('turbo','both');
  const reviewPath=arg('review',''),reviewBytes=reviewPath?await readFile(reviewPath):null,review=reviewBytes?JSON.parse(reviewBytes):null;
  const selection=review?selectFamilyReview(attackCatalog(),review,{heroes,faces,keys,variants}):null;
  const requested=selection?selection.requested:attackCatalog().filter(i=>heroes.includes(i.id)&&faces.includes(i.direction)&&
    (keys.length?keys.includes(i.key):i.family!=='normal-ground')&&
    (variants==='both'||i.turbo===(variants==='turbo')));
  const plan=requested.filter(i=>i.optInNow),pending=requested.filter(i=>!i.optInNow);
  assert.ok(plan.length,'No opt-in family binding is published. No Chrome launched.');
  await mkdir(out,{recursive:true});const hash=b=>createHash('sha256').update(b).digest('hex');
  const report={startedAt:new Date().toISOString(),fixtureSeed:73,mode:'families',plan,pendingBindings:[...pending,...(selection?.unknown.map(i=>({...i,reason:'No matching current core binding in QA catalog'}))||[])],reviewSelection:review?{path:reviewPath,sha256:hash(reviewBytes),requested:requested.map(i=>({character:i.id,action:i.action,direction:i.direction})),unknownBindings:selection.unknown}:null,
    boxes:browserBoxes(),sourceHash:hash(await readFile(new URL(import.meta.url))),htmlHash:hash(await readFile(new URL('../dist/salvadores-nacionais.html',import.meta.url))),
    cases:[],errors:[],requestFailures:[],failures:[],limitations:[
      'Core equality proves input/resource/event agreement, never anatomy, nozzle/eye calibration or artistic approval.',
      'Basic family episodes do not certify browser throw tech, adversary armor pressure, cancels or repeated mash.',
      'Training guard uses the real dummy policy: high projectiles may pass over a crouching dummy; oracle outcome is recorded, not relabelled as a block.',
      'Chrome mobile is emulation; no physical-phone, human control feel or FPS certification.'
    ]};
  const screenshotMode=arg('screenshots','all')==='yes'?'all':arg('screenshots','all');
  assert.ok(['all','primary','no'].includes(screenshotMode),'Use --screenshots=all|primary|no');
  report.capturePolicy={mode:screenshotMode,primary:'first scene of each binding and layout',secondary:'first actual contact/spawn plus recovery; no invented contact for a pure whiff',trace:'all ticks, geometry, events, drawings and assertions remain complete'};
  const save=()=>writeFile(out+'/result.json',JSON.stringify(report,null,2)+'\n');
  const canon=v=>JSON.parse(JSON.stringify(v));
  report.traceStorage=arg('split-cases','yes')==='yes'?'separate case files':'inline';
  const saveCase=async record=>{
    const at=report.cases.findIndex(c=>c.label===record.label);
    let summary=record;
    if(report.traceStorage==='separate case files'){
      await mkdir(out+'/cases',{recursive:true});const traceFile='cases/'+record.label+'.json';
      await writeFile(out+'/'+traceFile,JSON.stringify(record,null,2)+'\n');
      summary={...record,traceFile};delete summary.trace;
    }
    if(at<0)report.cases.push(summary);else report.cases[at]=summary;
  };
  const {chromium}=await import('playwright-core');const browser=await chromium.launch({executablePath:arg('chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless:true});report.browser=browser.version();monitorBrowserLifecycle(browser,report);
  try {
    for(const view of arg('viewports','desktop,mobile').split(',')){
      const mobile=view==='mobile';assert.ok(mobile||view==='desktop');
      const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
      try {
        const page=await context.newPage();page.setDefaultTimeout(120000);
        page.on('crash',()=>report.browserEvents?.push({at:new Date().toISOString(),event:'page-crash',url:page.url()}));
        page.on('close',()=>report.browserEvents?.push({at:new Date().toISOString(),event:'page-close',url:page.url()}));
        page.on('pageerror',e=>report.errors.push({view,message:e.message}));
        page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))report.errors.push({view,status:r.status(),url:r.url()});});
        page.on('requestfailed',r=>report.requestFailures.push({view,url:r.url(),error:r.failure()?.errorText}));
        await page.goto(arg('base','http://127.0.0.1:8871')+'/dist/salvadores-nacionais.html?boxes='+Number(browserBoxes())+(mobile?'&touch=1':''),{waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
        await enterTraining(page,plan[0].id,mobile);
        const widths=[...new Set(plan.map(i=>HERO_ART_ACTIONS[i.id][i.action][i.direction].runtimeScale*768))];
        await page.evaluate(installSpriteDrawCapture,{drawsKey:'__snDraws',compositesKey:'__snLayers',renderWidths:widths,cellSize:768});await page.evaluate(installGeometryCapture,{widths});
        let currentHero='';
        for(const item of plan){
          const meta=HERO_ART_ACTIONS[item.id][item.action][item.direction],m=item.turbo?ALL[item.id].moves[item.key].turbo:ALL[item.id].moves[item.key],recipe=attackRecipe(item.id,item.key,item.face,item.turbo);
          if(currentHero!==item.id){await page.evaluate(id=>{const a=__app;cancelAnimationFrame(a.raf);a.mode='training';a.autoplay=null;a.hero=__roster.HEROES.findIndex(h=>h.id===id);a.foe=__roster.HEROES.find(h=>h.id==='trunks');a.enterVs();a.render();},item.id);await page.waitForFunction(()=>{__app.render();return __app.vsReady&&__app.arenaWarm;});currentHero=item.id;}
          const presets={...recipe.setup,...(m.hold&&item.id==='dney'?{ammo:0}:{})};
          await applyBrowserInput(page,logicalInput(),mobile);await startAttackFixture(page,item.id,item.face,1000,false,presets);
          await enterAttackRecipe(page,recipe,mobile);
          await page.waitForFunction(({pack,action})=>{__app.render();const s=__spriteLoadStatus(pack)[action];if(s==='failed')throw Error('Native family strip failed');return s==='decoded';},{pack:meta.pack,action:item.action});
          if(item.key==='throw'&&arg('back-throw','no')==='yes'){
            // A backward presentation may turn into the independently drawn
            // opposite-facing atlas. Warm that real binding before this
            // native-art acceptance episode; cold previews are tested separately.
            const other=HERO_ART_ACTIONS[item.id][item.action][item.face>0?'left':'right'];
            if(other&&other.pack!==meta.pack){
              await startAttackFixture(page,item.id,-item.face,1000,false,presets);
              await enterAttackRecipe(page,attackRecipe(item.id,item.key,-item.face,item.turbo),mobile);
              await page.waitForFunction(({pack,action})=>{__app.render();return __spriteLoadStatus(pack)[action]==='decoded';},{pack:other.pack,action:item.action});
            }
          }
          const scenes=familyScenes(item,m,arg('extras','yes')==='yes');
          if(item.key==='throw'&&arg('back-throw','no')==='yes')scenes.push({kind:'back-held-until-grab',gap:140,block:false,holdTicks:0,backThrow:true});
          for(const [sceneNumber,scene] of scenes.entries()){
            const sceneRecipe=attackRecipe(item.id,item.key,item.face,item.turbo,{backThrow:!!scene.backThrow});
            const scenePresets={...presets,...scene.setup};
            const expectedKey=item.id==='dney'&&scenePresets.ammo===0&&item.key==='SA1'?null:item.id==='dney'&&scenePresets.ammo===0&&['5S','6S','4S','jS'].includes(item.key)?'click':item.key;sceneRecipe.expectedKey=expectedKey;
            const label=`${view}-${item.id}-${item.action}-${item.direction}-${scene.kind}`,followTicks=m.total+180;
            const oracle=coreAttackOracle({id:item.id,key:item.key,face:item.face,turbo:item.turbo,...scene,setup:scenePresets,followTicks});
            await applyBrowserInput(page,logicalInput(),mobile);await startAttackFixture(page,item.id,item.face,scene.gap,scene.block,scenePresets);
            const trace=await enterAttackRecipe(page,sceneRecipe,mobile,sceneRecipe.holdUntilGrab||logicalInput()),captured=new Set(),captures=[];
            let observedAttack=false,firstContactCaptured=false,recoveryCaptured=false;
            const capture=async row=>{
              if(screenshotMode==='no')return;
              const f=row.core.fighters[0],events=row.events.some(e=>['spawn','grab','hit','block','tech'].includes(e.t));
              const key=f.state+'/'+f.sf+'/'+(f.holdT||0),keySF=new Set([m.startup,m.startup+1,m.total-1,...m.spawn.map(x=>x.at),...m.hits.flatMap(h=>[h.from,h.to])]);
              const complete=screenshotMode==='all'||sceneNumber===0,actualAttack=f.state==='attack'&&f.moveKey===expectedKey;
              if(actualAttack)observedAttack=true;
              const actualMove=expectedKey===item.key?m:ALL[item.id].moves[expectedKey];
              const firstContact=!firstContactCaptured&&events;
              const recovery=observedAttack&&!recoveryCaptured&&(actualAttack&&f.sf===actualMove.total-1||!actualAttack&&['idle','crouch','land','air','throwEnd'].includes(f.state));
              const wanted=complete?(events||f.state==='attack'&&keySF.has(f.sf)||['throwing','throwEnd'].includes(f.state)&&f.sf===0):(firstContact||recovery);
              if(wanted&&!captured.has(key)&&captured.size<(complete?24:2)){
                captured.add(key);if(firstContact)firstContactCaptured=true;if(recovery)recoveryCaptured=true;
                const file=`${label}-${f.state}-sf${f.sf}-hold${f.holdT||0}.png`;
                captures.push({file,state:f.state,sf:f.sf,holdT:f.holdT||0,reason:complete?'full phase/spawn policy':[firstContact?'first contact/spawn':null,recovery?'recovery':null].filter(Boolean).join(' + ')});
                await page.screenshot({path:out+'/'+file});
              }
            };
            for(const row of trace)await capture(row);
            if(scene.holdTicks){await applyBrowserInput(page,recipe.holdInput,mobile);for(let n=0;n<scene.holdTicks;n++){const row=await page.evaluate(()=>__snTick());trace.push(row);await capture(row);}await applyBrowserInput(page,logicalInput(),mobile);}
            for(let n=0;n<followTicks;n++){
              const actor=trace.at(-1).core.fighters[0];
              await applyBrowserInput(page,scene.backThrow&&actor.state==='attack'&&actor.moveKey==='throw'?sceneRecipe.holdUntilGrab:familyContinuationInput(scene.controlScene,actor,n),mobile);
              const row=await page.evaluate(()=>__snTick());trace.push(row);await capture(row);
            }
            const record={label,view,id:item.id,action:item.action,key:item.key,direction:item.direction,turbo:item.turbo,scene,presets:scenePresets,expectedKey,followTicks,capturePolicy:{mode:screenshotMode,primaryScene:sceneNumber===0,captures},trace,assertionsPassed:false};await saveCase(record);await save();
            assert.equal(trace.length,oracle.trace.length,label+' trace length');
            for(let n=0;n<trace.length;n++)assert.deepEqual(canon(trace[n].core),canon(oracle.trace[n]),label+` core oracle tick${n}`);
            const seen=new Set();let nativeRows=0;
            for(const row of trace){
              const f=row.core.fighters[0];
              if(expectedKey!==item.key)continue; // resource remap is a mechanics/fallback probe, not original-action art acceptance
              const paired=item.key==='throw'&&assertPairedThrowDrawing(row,item.id,label);
              if(paired){seen.add(paired.index);nativeRows++;continue;}
              if(scene.backThrow){
                continue; // nonpaired legacy recovery is not new native-art acceptance
              }
              let timeline=f.state==='attack'&&f.moveKey===item.key?meta.timeline:item.key==='throw'?meta.timeline.phases?.[f.state]:null;
              if(!timeline)continue;
              let index=timeline.sfToDrawing?.[Math.min(f.sf,timeline.sfToDrawing.length-1)];
              if(f.state==='attack'&&m.hold&&f.sf===m.hold.at&&timeline.hold){const h=timeline.hold;index=h.drawings[Math.floor(f.holdT/h.sfPerDrawing)%h.drawings.length];}
              const body=actorBodyDraws(row);
              assert.ok(body.length,label+` missing native body ${f.state} SF${f.sf}`);
              for(const draw of body){assert.ok(draw.composited);assert.equal(draw.index,index,label+' authored index');assert.ok(Math.abs(draw.dest[2]-meta.runtimeScale*768)<.001);seen.add(draw.index);}nativeRows++;
            }
            if(!scene.backThrow&&expectedKey===item.key)assert.ok(nativeRows,label+' must really draw the published native binding');
            else if(scene.backThrow){assert.ok(trace.some(r=>r.core.fighters[0].state==='throwing'&&r.core.fighters[0].throwDir===-1),label+' back direction must be sampled at real grab');assert.ok(nativeRows,label+' must compose the approved paired back presentation');record.backwardArtCertified='paired-presentation-only';record.legacyReleaseRequired=false;record.legacyBackFlagSuperseded=arg('require-legacy-back','no')==='yes';}
            if(expectedKey!==item.key)record.artOfRemappedActionCertified=false;
            if(scene.controlScene?.mashLoops!=null)assert.equal(Math.max(...trace.map(r=>r.core.fighters[0].mashLoops)),scene.controlScene.mashLoops,label+' actual mash loops');
            if(scene.kind==='dog-cooldown')assert.equal(trace.flatMap(r=>r.events).filter(e=>e.t==='spawn'&&e.kind==='dog').length,0,label+' cooldown rejects helper spawn');
            record.nativeMuzzleProofs=[];
            if(item.id==='dney')for(const row of trace){
              const f=row.core.fighters[0],index=meta.timeline.sfToDrawing[f.sf],point=meta.attachments?.[index]?.muzzle;
              if(f.state!=='attack'||f.moveKey!==item.key||!point||!row.events.some(e=>e.t==='spawn'&&e.kind==='shot'))continue;
              const body=actorBodyDraws(row);assert.ok(body.length,label+' muzzle proof needs the real native body');
              const flash=row.presentationFx.find(p=>p.id==='dney'&&p.name==='disparo'&&p.nativeMuzzle?.frame===row.frame);
              assert.ok(flash?.nativeMuzzle.settled,label+' native flash must resolve in the first composed frame');
              const offset={x:(point[0]-384)*meta.runtimeScale,y:(point[1]-700)*meta.runtimeScale};
              assert.ok(Math.abs(flash.x-f.x-offset.x)<.001&&Math.abs(flash.y-(930-f.y)-offset.y)<.001,label+' flash point disagrees with observed muzzle');
              const real=row.muzzleDraws.find(d=>d.composited&&body.some(b=>Math.abs(d.root.x-b.root.x-offset.x)<.01&&Math.abs(d.root.y-b.root.y-offset.y)<.01));
              assert.ok(real,label+' calibrated flash must actually draw at the native muzzle');
              record.nativeMuzzleProofs.push({sf:f.sf,index,point,flash:{x:flash.x,y:flash.y},composited:true});
            }
            if(item.id==='dney'&&item.key==='SA3'){record.laserProofs=trace.map(row=>assertActualLaser(row,meta,m)).filter(Boolean);assert.ok(record.laserProofs.some(p=>p.active),label+' must observe an active procedural laser');record.laserWindowsObserved=m.hits.map(h=>({from:h.from,to:h.to,observedSF:[...new Set(record.laserProofs.filter(p=>p.active&&p.sf>=h.from&&p.sf<=h.to).map(p=>p.sf))]}));for(const h of record.laserWindowsObserved)assert.deepEqual(h.observedSF,Array.from({length:h.to-h.from+1},(_,n)=>h.from+n),label+' must visit every SF of each real laser hit window');}
            record.drawingsObserved=[...seen].sort((a,b)=>a-b);record.drawingsNotObserved=Array.from({length:12},(_,i)=>i).filter(i=>!seen.has(i));
            record.contactEvents=trace.flatMap(row=>row.events.filter(e=>['hit','block','perfect','grab','tech','armor'].includes(e.t)));
            record.spawnEvents=trace.flatMap(row=>row.events.filter(e=>e.t==='spawn'));
            if(!scene.backThrow&&expectedKey===item.key&&record.drawingsNotObserved.length)report.limitations.push({label,missingDrawings:record.drawingsNotObserved,reason:'Actual core path did not visit these drawings; duration/landing/phase was not altered to force twelve.'});
            record.assertionsPassed=true;await saveCase(record);await save();console.log('PASS family',label);
          }
        }
      } finally {await context.close();}
    }
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.requestFailures.filter(e=>e.error!=='net::ERR_ABORTED'),[]);report.passed=true;
  } catch(e){report.passed=false;report.failures.push({message:e.message,stack:e.stack});process.exitCode=1;console.error(e);}
  finally{report.finishedAt=new Date().toISOString();report.htmlHashAtEnd=hash(await readFile(new URL('../dist/salvadores-nacionais.html',import.meta.url)));if(report.htmlHashAtEnd!==report.htmlHash){report.passed=false;report.failures.push({message:'HTML changed during test'});process.exitCode=1;}report.closingBrowser=true;await browser.close();assertBrowserLifecycle(report);await save();}
}

export function monitorBrowserLifecycle(browser,report){
  report.browserEvents=[];
  browser.on('disconnected',()=>report.browserEvents.push({at:new Date().toISOString(),event:'browser-disconnected',expected:!!report.closingBrowser}));

  report.diagnostics={stderr:'Run with DEBUG=pw:browser and redirect stdout/stderr to preserve Chrome stderr and browser exit signals.',memory:'No RSS assumption is made from a page closure; process sampling is not enabled.'};
}

export function assertBrowserLifecycle(report){
  const unexpected=report.browserEvents?.filter(e=>e.event==='page-crash'||e.event==='browser-disconnected'&&!e.expected)||[];
  if(unexpected.length){report.passed=false;report.failures.push({message:'Unexpected browser lifecycle termination',events:unexpected});process.exitCode=1;}
}

export function browserBoxes(value=browserArg('boxes','yes')){
  assert.ok(['yes','no'].includes(value),'Use --boxes=yes|no');return value==='yes';
}

function browserArg(name,fallback){return process.argv.find(v=>v.startsWith(`--${name}=`))?.slice(name.length+3)??fallback;}
const jsonCanon=value=>JSON.parse(JSON.stringify(value));
const shaBytes=value=>createHash('sha256').update(value).digest('hex');
async function openExtraHarnessPage(browser,report,id,view,tag){
  const mobile=view==='mobile';assert.ok(mobile||view==='desktop');
  const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  try{
    const page=await context.newPage();page.setDefaultTimeout(120000);
        page.on('crash',()=>report.browserEvents?.push({at:new Date().toISOString(),event:'page-crash',url:page.url()}));
        page.on('close',()=>report.browserEvents?.push({at:new Date().toISOString(),event:'page-close',url:page.url()}));
    page.on('pageerror',e=>report.errors.push({view,tag,message:e.message}));
    page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))report.errors.push({view,tag,status:r.status(),url:r.url()});});
    page.on('requestfailed',r=>report.requestFailures.push({view,tag,url:r.url(),error:r.failure()?.errorText}));
    await page.goto(browserArg('base','http://127.0.0.1:8871')+'/dist/salvadores-nacionais.html?boxes='+Number(browserBoxes())+(mobile?'&touch=1':''),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__app?.frame>5&&!document.getElementById('loading'));
    await enterTraining(page,id,mobile);
    const widths=[...new Set(Object.values(HERO_ART_ACTIONS[id]||{}).flatMap(sides=>Object.values(sides).map(item=>item.runtimeScale*768)))];
    await page.evaluate(installSpriteDrawCapture,{drawsKey:'__snDraws',compositesKey:'__snLayers',renderWidths:widths,cellSize:768});
    await page.evaluate(installGeometryCapture,{widths});
    return{context,page,mobile};
  }catch(e){await context.close();throw e;}
}
async function extraReport(mode,details={}){
  const out=browserArg('out','');assert.ok(out,'Pass an exclusive evidence directory.');await mkdir(out,{recursive:true});
  const report={mode,startedAt:new Date().toISOString(),fixtureSeed:73,boxes:browserBoxes(),sourceHash:shaBytes(await readFile(new URL(import.meta.url))),htmlHash:shaBytes(await readFile(new URL('../dist/salvadores-nacionais.html',import.meta.url))),cases:[],errors:[],requestFailures:[],failures:[],...details};
  const save=()=>writeFile(out+'/result.json',JSON.stringify(report,null,2)+'\n');
  return{out,report,save};
}
async function finishExtraReport(report,save,browser){
  report.finishedAt=new Date().toISOString();report.htmlHashAtEnd=shaBytes(await readFile(new URL('../dist/salvadores-nacionais.html',import.meta.url)));
  report.sourceHashAtEnd=shaBytes(await readFile(new URL(import.meta.url)));
  if(report.htmlHashAtEnd!==report.htmlHash||report.sourceHashAtEnd!==report.sourceHash){report.passed=false;report.failures.push({message:'HTML or harness changed during execution'});process.exitCode=1;}
  report.closingBrowser=true;await browser.close();assertBrowserLifecycle(report);await save();
}
export function assertActualMuzzle(row,meta,requireOptical=false){
  const f=row.core.fighters[0],spawn=row.events.find(e=>e.t==='spawn'&&e.side===0&&e.kind==='shot');assert.ok(spawn,'Expected the first real shot spawn');
  const native=actorBodyDraws(row),legacy=actorLegacy(row),body=native.length?native:legacy;assert.ok(body.length,'Cold shot must actually compose a body');
  if(!native.length)assert.ok(body.some(d=>!d.sourceRect||d.visibleSource?.width>=d.sourceRect[2]&&d.visibleSource?.height>=d.sourceRect[3]),'Cold body source rectangle is clipped; this cannot certify the whole legacy cell');
  const index=native[0]?.index,point=native.length?meta?.attachments?.[index]?.muzzle:null;
  if(requireOptical){assert.ok(native.length,'Following episode must really draw native body');assert.ok(point,'Following native episode requires a calibrated muzzle');assert.equal(index,meta.timeline.sfToDrawing[f.sf],'Following optical proof must use the real SF drawing');}
  const offset=point?{x:(point[0]-384)*meta.runtimeScale,y:(point[1]-700)*meta.runtimeScale}:{x:spawn.x-f.x,y:f.y-spawn.y};
  if(!point){assert.ok(Math.abs(offset.x-110*f.face)<.001,'Legacy 5S origin must remain 110 in facing direction');assert.ok(Math.abs(offset.y+330)<.001,'Legacy 5S origin must retain its actual event height');}
  const flash=row.presentationFx.find(p=>p.id==='dney'&&p.name==='disparo'&&p.nativeMuzzle?.frame===row.frame);
  assert.ok(flash?.nativeMuzzle.settled,'The first flash must resolve during this render');
  assert.ok(Math.abs(flash.x-f.x-offset.x)<.001&&Math.abs(flash.y-(930-f.y)-offset.y)<.001,'Resolved flash origin differs from the observed sample/fallback');
  const actual=row.muzzleDraws.find(d=>d.composited&&body.some(b=>Math.abs(d.root.x-b.root.x-offset.x)<.01&&Math.abs(d.root.y-b.root.y-offset.y)<.01));
  assert.ok(actual,'The first flash must really drawImage a 240x200 effect and reach the game canvas');
  return{body:native.length?'native':'legacy',origin:point?'calibrated native muzzle':'legacy event origin',index,point,offset,flash:{x:flash.x,y:flash.y},actualDraw:actual};
}

/** First shot after the real VS: no attack warm-up, no forced HD body preload. */
export async function runColdMuzzleBrowser(){
  const {out,report,save}=await extraReport('cold-muzzle',{limitations:['Mobile is Chrome emulation; actual drawImage/composition does not certify physical controls or human visual acceptance.','The first body may legitimately stay legacy for its episode; only a following decoded episode can certify the calibrated native muzzle.']});
  const {chromium}=await import('playwright-core'),browser=await chromium.launch({executablePath:browserArg('chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless:true});report.browser=browser.version();monitorBrowserLifecycle(browser,report);
  const effects=['disparo','recarga','impacto','projetil','laser-carga','laser-feixe','laser-impacto'];
  try{
    for(const view of browserArg('viewports','desktop,mobile').split(','))for(const direction of browserArg('facings','right,left').split(',')){
      const face=direction==='left'?-1:1;assert.ok(direction==='left'||direction==='right');
      const h=await openExtraHarnessPage(browser,report,'dney',view,direction);
      try{
        const {page,mobile}=h,meta=HERO_ART_ACTIONS.dney['golpe-5S']?.[direction];
        const readiness=await page.evaluate(names=>Object.fromEntries(names.map(name=>[name,__spriteLoadStatus('fx-dney')[name]])),effects);
        assert.ok(effects.every(name=>readiness[name]==='decoded'),'All seven VS effects must still be resident before any shot');
        await applyBrowserInput(page,logicalInput(),mobile);await startAttackFixture(page,'dney',face,1000,false);
        const core=interactionFixture({id:'dney',face,gap:1000,setup:{}});
        const tick=async raw=>{await applyBrowserInput(page,raw,mobile);const row=await page.evaluate(()=>__snTick());step(core,raw,logicalInput());assert.deepEqual(jsonCanon(row.core),jsonCanon(coreCombatSnapshot(core)),'Cold-shot core oracle');return row;};
        const runEpisode=async(name,requireOptical)=>{
          const record={label:`${view}-dney-5S-${direction}-${name}`,view,direction,name,requireOptical,readinessBeforeAnyShot:readiness,noAttackWarmupBeforeFirstShot:true,trace:[],assertionsPassed:false};report.cases.push(record);
          let proof;
          for(let n=0;n<ALL.dney.moves['5S'].total+120;n++){
            const row=await tick(logicalInput(n===0?{S:1}:{}));record.trace.push(row);
            if(!proof&&row.events.some(e=>e.t==='spawn'&&e.kind==='shot'&&e.side===0)){
              await save();proof=assertActualMuzzle(row,meta,requireOptical);record.firstSpawnProof=proof;
              if(browserArg('screenshots','yes')!=='no')await page.screenshot({path:`${out}/${record.label}-first-flash.png`});
            }
            if(n>0&&row.state==='idle')break;
          }
          assert.ok(proof,'The episode must produce its real shot');assert.equal(record.trace.at(-1).state,'idle');record.assertionsPassed=true;await save();console.log('PASS cold muzzle',record.label,proof.body,proof.origin);
        };
        await runEpisode('first-after-vs',false);
        const spawnIndex=meta?.timeline.sfToDrawing[ALL.dney.moves['5S'].spawn[0].at];
        if(meta?.attachments?.[spawnIndex]?.muzzle){
          const waitStarted=Date.now();await page.waitForFunction(({pack,action})=>{const s=__spriteLoadStatus(pack)[action];if(s==='failed')throw Error('Native follow-up body failed');return s==='decoded';},{pack:meta.pack,action:'golpe-5S'});
          const waited=Date.now()-waitStarted,before=report.cases.length;await runEpisode('following-decoded-native',true);report.cases[before].decodeWaitAtRealIdleMs=waited;
        }else report.limitations.push({view,direction,reason:'No approved optical 5S metadata for this facing; first legacy-origin flash is tested, no native muzzle is certified.'});
      }finally{await h.context.close();}
    }
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.requestFailures.filter(e=>e.error!=='net::ERR_ABORTED'),[]);report.passed=true;
  }catch(e){report.passed=false;report.failures.push({message:e.message,stack:e.stack});process.exitCode=1;console.error(e);}
  finally{await finishExtraReport(report,save,browser);}
}

export function selectInteractionPrograms(requested,includeLegacyInitial=false,library=HERO_ART_ACTIONS){
  const hasNative=p=>!!library[p.id]?.[p.action]?.[p.direction];
  return {plan:requested.filter(p=>hasNative(p)||includeLegacyInitial).map(p=>({...p,legacyInitial:!hasNative(p)})),
    pending:requested.filter(p=>!hasNative(p)).map(p=>({...p,mechanicsIncluded:includeLegacyInitial,artCertified:false}))};
}
export function assertInteractionInitialDraw(row,plan,meta){
  const native=actorBodyDraws(row),legacy=actorLegacy(row).filter(d=>d.composited);
  if(plan.legacyInitial){
    assert.equal(native.length,0,'An unapproved initial action must not masquerade as native');
    assert.ok(legacy.length,'Legacy initial action must actually compose a body');
    return {native:false,legacy:true,artCertified:false,draws:legacy.map(d=>({index:d.index,sourceToken:d.sourceToken,sourceCell:d.sourceCell,dest:d.dest}))};
  }
  assert.ok(meta&&native.length,'Initial approved action must really draw native body');
  for(const d of native){assert.ok(d.composited);assert.equal(d.index,meta.timeline.sfToDrawing[row.sf]);}
  return {native:true,legacy:false,artCertified:true};
}

/** P1 keyboard/touch plus explicitly scripted CPU input through p2Input/brain.queue. */
export async function runInteractionsBrowser(){
  const heroes=browserArg('heroes',ATTACK_HEROES.join(',')).split(','),faces=browserArg('facings','right,left').split(',').map(s=>s==='left'?-1:1),scenes=browserArg('scenes',INTERACTION_SCENES.join(',')).split(',');
  const requested=heroes.flatMap(id=>faces.flatMap(face=>scenes.map(scene=>interactionPlan(id,face,scene))));
  const legacyOption=browserArg('include-legacy-initial','no');assert.ok(['yes','no'].includes(legacyOption),'Use --include-legacy-initial=yes|no');
  const {plan,pending}=selectInteractionPrograms(requested,legacyOption==='yes');
  assert.ok(plan.length,'No approved initial binding for interaction scenes; no Chrome launched');
  const {out,report,save}=await extraReport('interactions',{plan,pendingBindings:pending,includeLegacyInitial:legacyOption==='yes',limitations:['CPU is a declared brain.queue fixture through normal p2Input, not a second physical controller.','These interrupted paths do not certify all twelve poses or art of an unapproved cancel target.','Outside-armor probe strikes after the real action ended; it is not a dedicated recovery-frame boundary test.','Mobile is Chrome emulation; no physical-device or human playtest certification.']});
  await mkdir(out+'/cases',{recursive:true});
  const {chromium}=await import('playwright-core'),browser=await chromium.launch({executablePath:browserArg('chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless:true});report.browser=browser.version();monitorBrowserLifecycle(browser,report);
  try{
    for(const view of browserArg('viewports','desktop,mobile').split(','))for(const id of heroes){
      const items=plan.filter(p=>p.id===id);if(!items.length)continue;
      const h=await openExtraHarnessPage(browser,report,id,view,id),warmed=new Set();
      try{
        const {page,mobile}=h;
        for(const p of items){
          const meta=HERO_ART_ACTIONS[id]?.[p.action]?.[p.direction],warmKey=p.action+'/'+p.direction;
          if(!warmed.has(warmKey)){
            await applyBrowserInput(page,logicalInput(),mobile);await startAttackFixture(page,id,p.face,1000,false,p.setup);await enterAttackRecipe(page,attackRecipe(id,p.key,p.face),mobile);
            if(meta)await page.waitForFunction(({pack,action})=>{__app.render();const s=__spriteLoadStatus(pack)[action];if(s==='failed')throw Error('Interaction body failed');return s==='decoded';},{pack:meta.pack,action:p.action});
            else await page.waitForFunction(()=>{__app.render();const r=__snCapture(),f=r.position[0],margin=r.renderShake+.05;return r.legacy.some(d=>d.composited&&Math.abs(d.root.x-(f.x-r.camera))<=margin&&Math.abs(d.root.y-(930-f.y))<=margin);});
            warmed.add(warmKey);
          }
          await applyBrowserInput(page,logicalInput(),mobile);await startAttackFixture(page,id,p.face,p.gap,false,p.setup);
          const cpuTick=async raw=>{await page.evaluate(input=>{__app.dummy=2;__app.brain.queue=[input];},raw);return page.evaluate(()=>__snTick());};
          for(let n=0;n<p.guardWarm;n++)await cpuTick(logicalInput({G:1}));
          const oracle=interactionCoreOracle(p),memory={},trace=[],record={label:`${view}-${id}-${p.direction}-${p.scene}`,view,plan:p,initialArt:p.legacyInitial?'legacy-not-certified':'native',traceFile:null,assertionsPassed:false},captureKeys=new Set();
          const file='cases/'+record.label+'.json';record.traceFile=file;report.cases.push(record);
          for(let n=0;n<p.ticks;n++){
            const state=n?trace.at(-1).core:oracle.initial,input=interactionInputs(p,state,n,memory);
            await applyBrowserInput(page,input.player,mobile);const row=await cpuTick(input.cpu);trace.push(row);
            if(browserArg('screenshots','yes')!=='no'&&captureKeys.size<3){
              const event=row.events.find(e=>['grab','tech','armor','hit','block'].includes(e.t));
              if(event&&!captureKeys.has(event.t)){captureKeys.add(event.t);await page.screenshot({path:`${out}/${record.label}-${event.t}-sf${row.sf}.png`});}
            }
          }
          await writeFile(out+'/'+file,JSON.stringify({record,trace},null,2)+'\n');await save();
          assert.equal(trace.length,oracle.trace.length);
          for(let n=0;n<trace.length;n++){assert.deepEqual(jsonCanon(trace[n].core),jsonCanon(oracle.trace[n].core),record.label+` oracle tick${n}`);assert.deepEqual(jsonCanon(trace[n].input),jsonCanon([oracle.trace[n].input.player,oracle.trace[n].input.cpu]),record.label+' intended input must traverse real UI/CPU routes');}
          assertInteractionContract(p,trace);
          const initialRows=trace.filter(r=>r.state==='attack'&&r.moveKey===p.key);assert.ok(initialRows.length);
          record.initialDrawProofs=initialRows.map(row=>({sf:row.sf,...assertInteractionInitialDraw(row,p,meta)}));
          if(p.scene==='throw-back')for(const row of trace.filter(r=>['throwing','throwEnd'].includes(r.state)))assertPairedThrowDrawing(row,p.id,'Backward paired presentation');
          record.assertionsPassed=true;record.oracleTicks=trace.length;record.events=trace.flatMap(r=>r.events.filter(e=>['grab','tech','armor','hit','block','move'].includes(e.t)));await writeFile(out+'/'+file,JSON.stringify({record,trace},null,2)+'\n');await save();console.log('PASS interaction',record.label);
        }
      }finally{await h.context.close();}
    }
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.requestFailures.filter(e=>e.error!=='net::ERR_ABORTED'),[]);report.passed=true;
  }catch(e){report.passed=false;report.failures.push({message:e.message,stack:e.stack});process.exitCode=1;console.error(e);}
  finally{await finishExtraReport(report,save,browser);}
}

/** Portrait HUD/playability after upstream mobile merge; no PWA installation. */
export async function runMobileHudBrowser(){
  const {out,report,save}=await extraReport('mobile-hud',{limitations:['Chrome emulation at DPR1 only; no physical-phone, installation/fullscreen or human readability certification.','Hidden-tab pause is not re-tested here; portrait is deliberately playable in the merged upstream design.']});
  const {chromium}=await import('playwright-core'),browser=await chromium.launch({executablePath:browserArg('chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless:true});report.browser=browser.version();monitorBrowserLifecycle(browser,report);
  try{
    const h=await openExtraHarnessPage(browser,report,'dney','mobile','hud-orientation');
    try{
      const {page,mobile}=h;
      await applyBrowserInput(page,logicalInput(),mobile);await startAttackFixture(page,'dney',1,180,false);
      await enterAttackRecipe(page,attackRecipe('dney','5L',1),mobile);
      for(let n=0;n<120;n++){const row=await page.evaluate(()=>__snTick());if(row.state==='idle')break;}
      const before=await page.evaluate(()=>__snCapture());
      await applyBrowserInput(page,logicalInput({L:1,y:-1}),mobile);const held=await page.evaluate(()=>__snTick());assert.equal(held.input[0].L,1);
      await page.setViewportSize({width:390,height:844});await page.evaluate(()=>__app.render());
      await page.waitForFunction(()=>__app.mobilePortrait===true&&document.getElementById('mobile-hud')?.getBoundingClientRect().height>0);
      await applyBrowserInput(page,logicalInput(),mobile);
      const startFrame=await page.evaluate(()=>__app.st.frame);let portrait;
      for(let n=0;n<8;n++)portrait=await page.evaluate(()=>__snTick());
      assert.equal(portrait.frame-startFrame,8,'portrait must keep combat live');assert.equal(portrait.input[0].L,0);assert.equal(portrait.input[0].y,0);
      const hud=await page.evaluate(({fps,stock})=>{
        const a=__app,root=document.getElementById('mobile-hud'),rect=element=>{const r=element.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};};
        const controls=[...document.querySelectorAll('#btns [data-k]'),document.getElementById('dpad'),document.getElementById('tpause')].map(el=>{const r=rect(el),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{key:el.dataset.k||el.id,...r,reachable:at===el||el.contains(at)};});
        return{portrait:a.mobilePortrait,paused:a.paused,systemPaused:a.systemPaused,uiBlocked:!!a.uiBlocked,arena:rect(document.getElementById('game')),hud:rect(root),backing:{width:document.getElementById('game').width,height:document.getElementById('game').height},
          sides:a.st.f.map((f,i)=>{const el=root.querySelector('.fighter-'+i);return{name:el.querySelector('strong').textContent,hp:el.querySelector('.health-track i').style.width,stocks:el.querySelector('.meter-labels b').textContent,expected:{name:f.ch.name,hp:Math.round(f.hp/f.maxHp*100)+'%',stocks:String(Math.floor(f.super/stock))}};}),
          clock:root.querySelector('.round-clock b').textContent,expectedClock:String(Math.ceil(a.st.timer/fps)),controls};
      },{fps:SYS.FPS,stock:SYS.SUPER.stock});
      assert.equal(hud.paused,false);assert.equal(hud.systemPaused,false);assert.equal(hud.uiBlocked,false);assert.ok(hud.hud.width>0&&hud.hud.height>0);
      for(const side of hud.sides){assert.equal(side.name,side.expected.name);assert.equal(side.hp,side.expected.hp);assert.equal(side.stocks,side.expected.stocks);}assert.equal(hud.clock,hud.expectedClock);
      for(const control of hud.controls){assert.ok(control.width>0&&control.height>0&&control.x>=-.5&&control.y>=-.5&&control.x+control.width<=390.5&&control.y+control.height<=844.5,'portrait control clipped: '+control.key);assert.ok(control.reachable,'portrait control center obstructed: '+control.key);}
      if(browserArg('screenshots','yes')!=='no')await page.screenshot({path:out+'/portrait-hud-390x844.png'});
      await page.setViewportSize({width:844,height:390});await page.evaluate(()=>__app.render());await page.waitForFunction(()=>__app.mobilePortrait===false);
      const resumed=await page.evaluate(()=>__snTick());assert.equal(resumed.input[0].L,0);assert.equal(resumed.input[0].y,0);
      await page.locator('#tpause').tap();await page.evaluate(()=>__snTick());assert.equal(await page.evaluate(()=>__app.paused),true);
      const pausedAt=await page.evaluate(()=>__app.st.frame);for(let n=0;n<6;n++)await page.evaluate(()=>__snTick());assert.equal(await page.evaluate(()=>__app.st.frame),pausedAt);
      await page.locator('[data-action="pause-0"]').tap();await page.evaluate(()=>__snTick());assert.equal(await page.evaluate(()=>__app.paused),false);const unpaused=await page.evaluate(()=>__snTick());assert.ok(unpaused.frame>pausedAt);
      if(browserArg('screenshots','yes')!=='no')await page.screenshot({path:out+'/landscape-resumed-844x390.png'});
      report.cases.push({label:'portrait-hud-input-release-resume',before,held,portrait,hud,resumed,pausedAt,unpaused,assertionsPassed:true});await save();
    }finally{await h.context.close();}
    assert.deepEqual(report.errors,[]);assert.deepEqual(report.requestFailures.filter(e=>e.error!=='net::ERR_ABORTED'),[]);report.passed=true;
  }catch(e){report.passed=false;report.failures.push({message:e.message,stack:e.stack});process.exitCode=1;console.error(e);}
  finally{await finishExtraReport(report,save,browser);}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--describe')) console.log(JSON.stringify(attackCatalog(), null, 2));
  else if(process.argv.includes('--mode=mobile-hud'))await runMobileHudBrowser();
  else if(process.argv.includes('--mode=cold-muzzle'))await runColdMuzzleBrowser();
  else if(process.argv.includes('--mode=interactions'))await runInteractionsBrowser();
  else if(process.argv.includes('--mode=families'))await runAuthoredFamiliesBrowser();
  else await runAuthoredAttacksBrowser();
}

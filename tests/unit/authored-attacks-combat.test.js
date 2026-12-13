import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL } from '../../src/data/characters/index.js';
import { SYS } from '../../src/data/system.js';
import { createMatch, step } from '../../src/core/match.js';
import { attackCatalog, attackRecipe, logicalInput, FIRST_NORMALS, coreAttackOracle } from '../../tools/validate-authored-attacks-browser.mjs';

function fixture(id, face, gap = 180, setup = {}) {
  const st = createMatch({ chars: [ALL[id], ALL.trunks], training: false, seed: 73 });
  while (st.phase === 'intro') step(st);
  st.f[0].x = 1200; st.f[1].x = 1200 + face * gap; step(st);
  if (setup.super != null) st.f[0].super = setup.super;
  if (setup.ammo != null) { st.f[0].res.ammo = setup.ammo; st.f[0].res.auto = 0; }
  return st;
}

function advance(st, raw = logicalInput(), other = logicalInput(), trace = []) {
  const f = st.f[0], before = { sf: f.sf, hitstop: f.hitstop, freeze: st.freeze };
  step(st, raw, other);
  const row = { state: f.state, sf: f.sf, y: f.y, moveKey: f.moveKey, hitstop: f.hitstop,
    freeze: st.freeze, hp: st.f.map(x => x.hp), ginga: f.ginga, super: f.super, ammo: f.res.ammo,
    throwDir:f.throwDir,x:f.x,otherX:st.f[1].x,entities: st.ents.map(e => ({ id: e.id, owner: e.owner, kind: e.kind, age: e.age })), events: st.events.map(e => ({ ...e })) };
  trace.push(row);
  if (before.freeze > 0 || before.hitstop > 0) assert.equal(f.sf, before.sf, 'freeze/hitstop must preserve SF');
  return row;
}

function actuate(st, recipe, other = logicalInput(), trace = []) {
  for (const op of recipe.steps) {
    if (op.until === 'air') {
      for (let i = 0; i < op.maxTicks && st.f[0].state !== 'air'; i++) advance(st, op.input, other, trace);
      assert.equal(st.f[0].state, 'air', 'real jump must become airborne');
    } else for (let i = 0; i < op.ticks; i++) advance(st, op.input, other, trace);
  }
  return trace;
}

for (const item of attackCatalog()) {
  test(`[actuation] ${item.id}/${item.action}/${item.direction} uses real input`, () => {
    const recipe = item.recipe, st = fixture(item.id, item.face, 1000, recipe.setup), trace = [];
    const initialGinga = st.f[0].ginga, initialSuper = st.f[0].super;
    actuate(st, recipe, logicalInput(), trace);
    const started = trace.flatMap(r => r.events).filter(e => e.t === 'move' || e.t === 'super');
    assert.equal(st.f[0].state, 'attack'); assert.equal(st.f[0].moveKey, item.key);
    assert.equal(st.f[0].move.isTurbo, item.turbo);
    assert.ok(started.length);
    assert.equal(st.f[0].move.total, item.duration);
    if (item.cost.super) assert.equal(st.f[0].super, initialSuper - item.cost.super);
    if (item.turbo) assert.equal(st.f[0].ginga, initialGinga - SYS.GINGA.turbo);
    else if (item.cost.ginga) assert.equal(st.f[0].ginga, initialGinga - item.cost.ginga);
  });
}

for (const id of ['majis', 'chapuh', 'dney']) for (const key of FIRST_NORMALS) for (const face of [1, -1]) {
  for (const kind of ['hit', 'block', 'whiff']) test(`[normals] ${id}/${key}/${face}: ${kind}, unique event and recovery`, () => {
    const recipe = attackRecipe(id, key, face), st = fixture(id, face, kind === 'whiff' ? 1000 : 180), m = ALL[id].moves[key];
    const guard = kind === 'block' ? logicalInput({ G: 1, y: m.hits[0].guard === 'low' ? -1 : 0 }) : logicalInput();
    if (kind === 'block') for (let i = 0; i < 8; i++) advance(st, logicalInput(), guard);
    const hp = st.f[1].hp, trace = []; actuate(st, recipe, guard, trace);
    for (let i = 0; i < m.total + 100; i++) advance(st, logicalInput(), guard, trace);
    const contacts = trace.flatMap(row => row.events.filter(e => ['hit', 'block', 'perfect'].includes(e.t)).map(e => ({ ...e, sf: row.sf })));
    assert.equal(contacts.length, kind === 'whiff' ? 0 : 1);
    if (kind !== 'whiff') {
      assert.equal(contacts[0].t, kind);
      assert.ok(m.hits.some(h => contacts[0].sf >= h.from && contacts[0].sf <= h.to));
    }
    if (kind === 'hit') { assert.equal(contacts[0].dmg, m.hits[0].dmg); assert.equal(hp - st.f[1].hp, m.hits[0].dmg); }
    else assert.equal(st.f[1].hp, hp);
    assert.equal(st.f[0].state, 'idle'); assert.equal(st.f[0].moveKey, null);
  });
}

// Full lifecycles and declared spawn timing; does not force contacts where the
// real trajectory misses a stationary rival (e.g. high shots over crouch).
for(const item of attackCatalog())test(`[lifecycle] ${item.id}/${item.action}/${item.direction}: recovery and spawn windows`,()=>{
  const m=item.turbo?ALL[item.id].moves[item.key].turbo:ALL[item.id].moves[item.key];
  const oracle=coreAttackOracle({...item,gap:1000,followTicks:m.total+180});
  const f=oracle.trace.at(-1).fighters[0];assert.equal(f.state,'idle');assert.equal(f.moveKey,null);
  const spawns=oracle.trace.flatMap(r=>r.events.filter(e=>e.t==='spawn'&&e.side===0).map(e=>({event:e,sf:r.fighters[0].sf})));
  assert.equal(spawns.length,m.spawn.length,'each declared spawn happens exactly once with initial resources');
  assert.deepEqual(spawns.map(e=>e.sf).sort((a,b)=>a-b),m.spawn.map(e=>e.at).sort((a,b)=>a-b));
  const firstAgeZeroIds=new Map();let previous=oracle.initial;
  for(const row of oracle.trace){
    for(let side=0;side<2;side++)if(previous.freeze>0||previous.fighters[side].hitstop>0)assert.equal(row.fighters[side].sf,previous.fighters[side].sf,'hitstop/freeze preserves both fighter clocks');
    previous=row;
    const actor=row.fighters[0];assert.ok(actor.ginga>=0&&actor.ginga<=SYS.GINGA.max);assert.ok(actor.super>=0&&actor.super<=SYS.SUPER.max);
    if(item.id==='dney')assert.ok(actor.res.ammo>=0&&actor.res.ammo<=6);
    const ids=row.entities.map(e=>e.id);assert.equal(new Set(ids).size,ids.length,'simultaneous entities have distinct IDs');
    for(const e of row.entities)if(e.age<=1){const old=firstAgeZeroIds.get(e.id);if(old)assert.equal(old.kind,e.kind);else firstAgeZeroIds.set(e.id,{kind:e.kind});}
  }
});

for(const id of ['majis','chapuh','dney'])for(const face of [1,-1])for(const kind of ['hit','guard','whiff','tech'])test(`[throw] ${id}/${face}/${kind}: real input, phases and one result`,()=>{
  const st=fixture(id,face,kind==='whiff'?700:140),trace=[],guard=kind==='guard'?logicalInput({G:1}):logicalInput();
  if(kind==='guard')for(let n=0;n<8;n++)advance(st,logicalInput(),guard);
  const hp=st.f[1].hp;actuate(st,attackRecipe(id,'throw',face),guard,trace);
  let techSent=false;
  for(let n=0;n<160;n++){
    const raw=kind==='tech'&&!techSent&&st.f[1].state==='thrown'?logicalInput({T:1}):guard;
    if(raw.T)techSent=true;advance(st,logicalInput(),raw,trace);
  }
  const events=trace.flatMap(r=>r.events),grab=events.filter(e=>e.t==='grab'),hits=events.filter(e=>e.t==='hit'&&e.thrown),tech=events.filter(e=>e.t==='tech');
  assert.equal(grab.length,kind==='whiff'?0:1);assert.equal(hits.length,['hit','guard'].includes(kind)?1:0);assert.equal(tech.length,kind==='tech'?1:0);
  if(hits.length){assert.equal(hits[0].dmg,ALL[id].moves.throw.hits[0].dmg);assert.equal(hp-st.f[1].hp,hits[0].dmg);assert.ok(trace.some(r=>r.state==='throwing'));assert.ok(trace.some(r=>r.state==='throwEnd'));}
  else assert.equal(st.f[1].hp,hp);
  assert.equal(st.f[0].state,'idle');
});

for(const id of ['majis','chapuh','dney'])for(const face of [1,-1])test(`[armor] ${id}/${face}: real rival light is absorbed inside armor window`,()=>{
  const st=fixture(id,face,180),trace=[],hp=st.f[0].hp,cost=st.f[0].ginga;
  advance(st,logicalInput({G:1,H:1}),logicalInput({L:1}),trace);
  for(let n=0;n<12;n++)advance(st,logicalInput(),logicalInput(),trace);
  const rows=trace.filter(r=>r.events.some(e=>e.t==='armor'&&e.side===0));assert.equal(rows.length,1);
  const m=ALL[id].moves.blindado;assert.ok(rows[0].sf>=m.armor.from&&rows[0].sf<=m.armor.to);assert.equal(rows[0].state,'attack');assert.equal(rows[0].moveKey,'blindado');
  assert.equal(hp-st.f[0].hp,Math.round(ALL.trunks.moves['5L'].hits[0].dmg*.5));assert.equal(st.f[0].armorLeft,m.armor.hits-1);assert.equal(st.f[0].ginga,cost-SYS.GINGA.blindado);
});

for(const item of attackCatalog().filter(i=>i.id==='dney'&&['5S','6S','4S','jS'].includes(i.key)))test(`[ammo] ${item.action}/${item.direction}: one bullet per successful spawn and last bullet bonus`,()=>{
  const m=item.turbo?ALL.dney.moves[item.key].turbo:ALL.dney.moves[item.key];
  for(const ammo of [6,1]){
    const r=coreAttackOracle({...item,gap:180,setup:{ammo},followTicks:m.total+30});
    const spawns=r.trace.filter(row=>row.events.some(e=>e.t==='spawn'));assert.equal(spawns.length,Math.min(ammo,m.spawn.length));spawns.forEach((row,i)=>assert.equal(row.fighters[0].res.ammo,ammo-i-1));
    const pops=r.trace.flatMap(row=>row.events).filter(e=>e.t==='pop'&&e.str==='TIRO CERTEIRO!');assert.equal(pops.length,ammo===1?1:0);
    const hits=r.trace.flatMap(row=>row.events).filter(e=>e.t==='hit');assert.equal(hits.length,Math.min(ammo,m.spawn.length),'close stationary target is reached by the real shot trajectory');
    if(ammo===1){const base=coreAttackOracle({...item,gap:180,setup:{ammo:6},followTicks:m.total+30}).trace.flatMap(row=>row.events).find(e=>e.t==='hit');assert.equal(hits[0].dmg,Math.round(base.dmg*1.5));}
  }
});

for(const face of [1,-1])for(const holdTicks of [0,54,110])test(`[reload] dney/${face}/hold${holdTicks}: partial, held and cap by real input`,()=>{
  const r=coreAttackOracle({id:'dney',key:'2S',face,gap:1000,setup:{ammo:0},holdTicks,followTicks:45});
  const maxHold=Math.max(...r.trace.map(row=>row.fighters[0].holdT));assert.ok(maxHold<=ALL.dney.moves['2S'].hold.max);
  assert.equal(r.trace.at(-1).fighters[0].res.ammo,holdTicks===0?1:6);
  assert.equal(r.trace.flatMap(row=>row.events).filter(e=>e.t==='spawn').length,0);assert.equal(r.trace.at(-1).fighters[0].state,'idle');
  if(holdTicks===110)assert.equal(maxHold,60);
});
for(const face of [1,-1])test(`[resources] dney/${face}: command hit reload and tactical roll reload`,()=>{
  for(const [key,gap,expected] of [['c1',180,3],['c1',1000,2],['c2',1000,4]]){
    const r=coreAttackOracle({id:'dney',key,face,gap,setup:{ammo:2},followTicks:80});assert.equal(r.trace.at(-1).fighters[0].res.ammo,expected);
  }
});

for(const id of ['majis','chapuh','dney'])for(const face of [1,-1])for(const kind of ['hit','block','whiff'])test(`[cancel] ${id}/${face}/${kind}: medium into special only after connection`,()=>{
  const st=fixture(id,face,kind==='whiff'?1000:180),guard=kind==='block'?logicalInput({G:1}):logicalInput(),trace=[];
  if(kind==='block')for(let n=0;n<8;n++)advance(st,logicalInput(),guard);
  actuate(st,attackRecipe(id,'5M',face),guard,trace);const first=ALL[id].moves['5M'];
  for(let n=0;n<70;n++){
    if(st.f[0].connected||kind==='whiff'&&st.f[0].sf===first.hits[0].to)break;
    advance(st,logicalInput(),guard,trace);
  }
  assert.equal(st.f[0].state,'attack');advance(st,logicalInput({S:1}),guard,trace);
  for(let n=0;n<first.total+50;n++)advance(st,logicalInput(),guard,trace);
  const starts=trace.flatMap(row=>row.events).filter(e=>e.t==='move'&&e.side===0&&e.key==='5S');
  assert.equal(starts.length,kind==='whiff'?0:1);
});

for(const id of ['majis','chapuh','dney'])for(const key of ['jL','jM','jH'])for(const face of [1,-1])for(const kind of ['hit','block','whiff'])test(`[air] ${id}/${key}/${face}/${kind}: real jump, contact and landing`,()=>{
  const st=fixture(id,face,kind==='whiff'?1000:180),guard=kind==='block'?logicalInput({G:1}):logicalInput(),trace=[];
  if(kind==='block')for(let n=0;n<8;n++)advance(st,logicalInput(),guard);
  const hp=st.f[1].hp;actuate(st,attackRecipe(id,key,face),guard,trace);
  assert.ok(st.f[0].y>0);assert.equal(st.f[0].moveKey,key);
  for(let n=0;n<160;n++)advance(st,logicalInput(),guard,trace);
  const contacts=trace.flatMap(row=>row.events.filter(e=>['hit','block','perfect'].includes(e.t)).map(e=>({...e,sf:row.sf})));
  assert.equal(contacts.length,kind==='whiff'?0:1);
  if(contacts.length){assert.equal(contacts[0].t,kind);assert.ok(ALL[id].moves[key].hits.some(h=>contacts[0].sf>=h.from&&contacts[0].sf<=h.to));}
  if(kind==='hit')assert.equal(hp-st.f[1].hp,contacts[0].dmg);else assert.equal(st.f[1].hp,hp);
  assert.ok(trace.some(row=>row.events.some(e=>e.t==='land'&&e.side===0)));assert.equal(st.f[0].state,'idle');assert.equal(st.f[0].y,0);
});

for(const id of ['majis','chapuh','dney'])for(const face of [1,-1])for(const intent of ['forward','back-held-until-grab','back-pulse-only'])test(`[throw-direction] ${id}/${face}/${intent}: direction is sampled at grab`,()=>{
  const st=fixture(id,face,140),trace=[],back=intent!=='forward',held=intent==='back-held-until-grab';
  advance(st,logicalInput({T:1,x:back?-face:0}),logicalInput(),trace);
  for(let n=0;n<120;n++)advance(st,logicalInput({x:held&&st.f[0].state==='attack'&&st.f[0].moveKey==='throw'?-face:0}),logicalInput(),trace);
  const grabbed=trace.find(row=>row.events.some(e=>e.t==='grab'));assert.ok(grabbed);assert.equal(grabbed.throwDir,held?-1:1);
  const release=trace.find(row=>row.events.some(e=>e.t==='hit'&&e.thrown));assert.ok(release);
  if(held)assert.equal(release.otherX,release.x-face*90,'real back release crosses behind the thrower');
  else assert.ok((release.otherX-release.x)*face>0,'release stays forward when back was released before grab');
  assert.equal(st.f[0].state,'idle');
});

// New browser scene policies are proven here without claiming Chrome coverage.
for(const item of attackCatalog().filter(i=>i.id==='chapuh'&&i.key==='5S'))for(const loops of [0,1,2])test(`[mash-program] ${item.action}/${item.direction}/${loops}: real repeated S edges stop after requested loops`,()=>{
  const r=coreAttackOracle({...item,gap:1000,controlScene:{mashLoops:loops},followTicks:240});
  assert.equal(Math.max(...r.trace.map(row=>row.fighters[0].mashLoops)),loops);
  assert.equal(r.trace.flatMap(row=>row.events).filter(e=>e.t==='move'&&e.side===0&&e.key==='5S').length,1,'mash must not retrigger a new action after idle');
  assert.equal(r.trace.at(-1).fighters[0].state,'idle');
});
for(const item of attackCatalog().filter(i=>i.id==='chapuh'&&['6S','4S'].includes(i.key)))for(const cooldown of [0,300])test(`[dog-policy] ${item.action}/${item.direction}/cd${cooldown}: resource gate produces or rejects helper`,()=>{
  const r=coreAttackOracle({...item,gap:180,setup:{dog:cooldown},followTicks:180});
  const spawns=r.trace.flatMap(row=>row.events).filter(e=>e.t==='spawn'&&e.kind==='dog');assert.equal(spawns.length,cooldown?0:1);
  if(cooldown)assert.ok(r.trace.flatMap(row=>row.events).some(e=>e.t==='pop'&&/volt|fora|cad|cadê|cham|antônio/i.test(e.str)));
});
for(const item of attackCatalog().filter(i=>i.id==='dney'&&['5S','6S','4S','jS'].includes(i.key)))test(`[empty-policy] ${item.action}/${item.direction}: requested shot remaps to click with zero ammo`,()=>{
  const r=coreAttackOracle({...item,gap:180,setup:{ammo:0},followTicks:100});
  assert.equal(r.trace.find(row=>row.fighters[0].state==='attack').fighters[0].moveKey,'click');assert.equal(r.trace.flatMap(row=>row.events).filter(e=>e.t==='spawn').length,0);
  assert.ok(r.trace.flatMap(row=>row.events).some(e=>e.t==='pop'&&e.str==='SEM BALA!'));
});
for(const face of [1,-1])for(const ammo of [0,1])test(`[empty-super] dney/SA1/${face}/ammo${ammo}: empty ammunition preserves stock; available bullets determine shots`,()=>{
  const r=coreAttackOracle({id:'dney',key:'SA1',face,gap:180,setup:{ammo,super:3000},followTicks:140});
  assert.equal(r.trace[0].fighters[0].super,ammo===0?3000:2000);assert.equal(r.trace.flatMap(row=>row.events).filter(e=>e.t==='spawn').length,ammo);
});
for(const id of ['majis','chapuh','dney'])for(const face of [1,-1])test(`[held-2L-core] ${id}/${face}: keep down through recovery, then release`,()=>{
  const st=fixture(id,face,1000),trace=[];actuate(st,attackRecipe(id,'2L',face),logicalInput(),trace);
  for(let n=0;n<80&&st.f[0].state==='attack';n++)advance(st,logicalInput({y:-1}),logicalInput(),trace);
  assert.equal(st.f[0].state,'crouch');assert.equal(st.f[0].sf,0);
  for(let n=0;n<8;n++)advance(st,logicalInput({y:-1}),logicalInput(),trace);
  assert.equal(st.f[0].state,'crouch');assert.equal(st.f[0].sf,8);advance(st,logicalInput(),logicalInput(),trace);assert.equal(st.f[0].state,'idle');
});


import {INTERACTION_SCENES,interactionPlan,interactionCoreOracle,assertInteractionContract,assertActualMuzzle} from '../../tools/validate-authored-attacks-browser.mjs';
for(const id of ['majis','chapuh','dney'])for(const face of [1,-1])for(const scene of INTERACTION_SCENES)test(`[CPU-program] ${id}/${face}/${scene}: normal inputs satisfy the explicit interaction contract`,()=>{
  const plan=interactionPlan(id,face,scene),oracle=interactionCoreOracle(plan);assertInteractionContract(plan,oracle.trace);
});
test('first-flash evidence rejects an FX object unless its effect actually reached the game canvas',()=>{
  const row={frame:73,renderShake:0,camera:0,position:[{x:1200,y:0}],core:{fighters:[{x:1200,y:0,face:1,sf:10}]},geometry:[],legacy:[{root:{x:1200,y:930},index:0,composited:true}],events:[{t:'spawn',side:0,kind:'shot',x:1310,y:330}],presentationFx:[{id:'dney',name:'disparo',x:1310,y:600,nativeMuzzle:{frame:73,settled:true}}],muzzleDraws:[]};
  assert.throws(()=>assertActualMuzzle(row,undefined),/must really drawImage/);
  row.muzzleDraws.push({root:{x:1310,y:600},dest:[-120,-100,240,200],composited:true});assert.equal(assertActualMuzzle(row,undefined).origin,'legacy event origin');
  Object.assign(row.legacy[0],{sourceRect:[0,0,768,768],visibleSource:{width:512,height:512}});assert.throws(()=>assertActualMuzzle(row,undefined),/source rectangle is clipped/);
});
test('optical first-flash assertion preserves asymmetric native-left world coordinates',()=>{
  const meta={runtimeScale:.768,timeline:{sfToDrawing:Array(40).fill(4)},attachments:Array.from({length:12},()=>({muzzle:[230,270]}))},x=1200+(230-384)*.768,y=930+(270-700)*.768;
  const row={frame:74,renderShake:0,camera:0,position:[{x:1200,y:0}],core:{fighters:[{x:1200,y:0,face:-1,sf:10}]},geometry:[{root:{x:1200,y:930},index:4,composited:true}],legacy:[],events:[{t:'spawn',side:0,kind:'shot',x:1090,y:330}],presentationFx:[{id:'dney',name:'disparo',x,y,nativeMuzzle:{frame:74,settled:true}}],muzzleDraws:[{root:{x,y},dest:[-120,-100,240,200],composited:true}]};
  assert.equal(assertActualMuzzle(row,meta,true).origin,'calibrated native muzzle');row.muzzleDraws=[];assert.throws(()=>assertActualMuzzle(row,meta,true),/must really drawImage/);
});


import {installGeometryCapture,actorBodyDraws} from '../../tools/validate-authored-attacks-browser.mjs';
test('the actual capture normalizes changing mobile backing stores before per-axis actor and muzzle association',t=>{
  const previous={window:globalThis.window,document:globalThis.document,OffscreenCanvas:globalThis.OffscreenCanvas};
  class Context{constructor(canvas){this.canvas=canvas;this.matrix={a:1,b:0,c:0,d:1,e:0,f:0};}getTransform(){return this.matrix;}drawImage(){}}
  const original=Context.prototype.drawImage,canvas={width:1920,height:1080},c=new Context(canvas);canvas.getContext=()=>c;
  const st=createMatch({chars:[ALL.dney,ALL.trunks],training:false,seed:73});st.f[0].x=1200;st.f[0].y=100;
  globalThis.OffscreenCanvas=undefined;globalThis.document={getElementById:()=>canvas};globalThis.window={__app:{st,frame:1,cam:600,fx:{shake:22,parts:[]}},__snDraws:[],__snLayers:new Set()};
  t.after(()=>{Context.prototype.drawImage=original;Object.assign(globalThis,previous);});
  installGeometryCapture({widths:[.768*768]});
  for(const width of [1920,768,1280]){
    canvas.width=width;canvas.height=width*9/16;const scale=width/1920,base={x:1200-600+17,y:930-100+13};
    window.__snGeo=[];window.__snMuzzleDraws=[];
    c.matrix={a:scale,b:0,c:0,d:scale,e:base.x*scale,f:base.y*scale};
    c.drawImage({width:9216},0,0,768,768,-384,-700,.768*768,.768*768);
    c.matrix={...c.matrix,e:(base.x+110)*scale,f:(base.y-330)*scale};c.drawImage({width:800},0,0,200,200,-120,-100,240,200);
    const row=window.__snCapture(),body=actorBodyDraws(row);assert.equal(body.length,1);assert.ok(Math.abs(body[0].root.x-base.x)<1e-8);assert.ok(Math.abs(body[0].rootBacking.x-base.x*scale)<1e-8);
    assert.ok(Math.abs(row.muzzleDraws[0].root.x-body[0].root.x-110)<1e-8);assert.ok(Math.abs(row.muzzleDraws[0].root.y-body[0].root.y+330)<1e-8);
    window.__snGeo=[];c.matrix={a:scale,b:0,c:0,d:scale,e:(1200-600+23)*scale,f:(930-100)*scale};c.drawImage({width:9216},0,0,768,768,-384,-700,.768*768,.768*768);
    assert.equal(actorBodyDraws(window.__snCapture()).length,0,'normalization must not inflate the actual shake bound');
  }
});


test('legacy capture uses actual512/768 cells, rejects FX with the same atlas size and requires offscreen composition',t=>{
  const previous={window:globalThis.window,document:globalThis.document,OffscreenCanvas:globalThis.OffscreenCanvas};
  class Context{constructor(canvas){this.canvas=canvas;this.matrix={a:1,b:0,c:0,d:1,e:1200,f:930};}getTransform(){return this.matrix;}drawImage(){}}
  const original=Context.prototype.drawImage,canvas={width:1920,height:1080},c=new Context(canvas);canvas.getContext=()=>c;
  class Offscreen{constructor(width,height){this.width=width;this.height=height;this.context=new Context(this);}getContext(){return this.context;}}
  const st=createMatch({chars:[ALL.dney,ALL.trunks],training:false,seed:73});st.f[0].x=1200;st.f[0].y=0;
  globalThis.document={getElementById:()=>canvas};globalThis.OffscreenCanvas=Offscreen;globalThis.window={__app:{st,frame:1,cam:0,fx:{shake:0,parts:[]}},__snDraws:[],__snLayers:new Set()};
  t.after(()=>{Context.prototype.drawImage=original;Object.assign(globalThis,previous);});installGeometryCapture({widths:[.768*768]});
  for(const cell of [512,768]){
    window.__snLegacy=[];c.drawImage({width:cell*4,height:cell},cell*2,0,cell,cell,-384,-700,768,768);
    let row=window.__snCapture();assert.equal(row.legacy.length,1);assert.equal(row.legacy[0].sourceCell,cell);assert.equal(row.legacy[0].index,2);assert.equal(row.legacy[0].composited,true);assert.equal(actorBodyDraws(row,'legacy').length,1);
    window.__snLegacy=[];c.drawImage({width:cell*4,height:cell},0,0,cell,cell,-120,-100,240,200);assert.equal(window.__snCapture().legacy.length,0,'FX atlas cannot stand in for a body');
    c.drawImage({width:cell,height:cell},0,0,cell,cell,-384,-700,768,768);row=window.__snCapture();assert.equal(row.legacy[0].captureKind,'legacy-poster');assert.equal(row.legacy[0].visibleSource.width,cell);
  }
  window.__snLegacy=[];window.__snCompositions=[];const layer=new Offscreen(1024,1024),lc=layer.getContext('2d');lc.matrix={a:1,b:0,c:0,d:1,e:400,f:800};
  lc.drawImage({width:2048,height:512},512,0,512,512,-384,-700,768,768);assert.equal(window.__snCapture().legacy[0].composited,false);
  c.matrix={a:1,b:0,c:0,d:1,e:0,f:0};c.drawImage(layer,0,0,1024,1024,800,130,1024,1024);const row=window.__snCapture();assert.equal(row.legacy[0].composited,true);assert.deepEqual(row.legacy[0].root,{x:1200,y:930});assert.equal(actorBodyDraws(row,'legacy').length,1);
});

for(const face of [1,-1])for(const turbo of [false,true])test(`[held-2S-core] majis/${face}/${turbo?'turbo':'base'}: real input keeps the variant and returns to crouch`,()=>{
  const st=fixture('majis',face,1000),trace=[];actuate(st,attackRecipe('majis','2S',face,turbo),logicalInput(),trace);assert.equal(st.f[0].move.isTurbo,turbo);
  for(let n=0;n<120&&st.f[0].state==='attack';n++)advance(st,logicalInput({y:-1}),logicalInput(),trace);
  assert.equal(st.f[0].state,'crouch');assert.equal(st.f[0].sf,0);advance(st,logicalInput(),logicalInput(),trace);assert.equal(st.f[0].state,'idle');
});

import {assertActualLaser,selectFamilyReview} from '../../tools/validate-authored-attacks-browser.mjs';

for(const face of [1,-1])for(const backing of [1920,768])test(`[laser actual Canvas capture] face${face} backing${backing}: exact eye, six windows, composed layer and negatives`,t=>{
  const prior={window:globalThis.window,document:globalThis.document,OffscreenCanvas:globalThis.OffscreenCanvas};
  class Context{
    constructor(canvas){this.canvas=canvas;this.matrix={a:1,b:0,c:0,d:1,e:0,f:0};this.globalAlpha=1;this.strokeStyle='#000000';this.lineWidth=1;this.lineCap='butt';this.globalCompositeOperation='source-over';}
    getTransform(){return this.matrix;}drawImage(){}beginPath(){}moveTo(){}lineTo(){}arc(){}stroke(){}fill(){}closePath(){}
  }
  class Offscreen{constructor(w,h){this.width=w;this.height=h;this.context=new Context(this);}getContext(){return this.context;}}
  const originals=Object.fromEntries(Object.getOwnPropertyNames(Context.prototype).map(k=>[k,Context.prototype[k]]));
  const canvas={width:backing,height:backing*9/16},c=new Context(canvas);canvas.getContext=()=>c;
  const st=createMatch({chars:[ALL.dney,ALL.trunks],training:false,seed:73}),f=st.f[0],move=ALL.dney.moves.SA3;
  // A synthetic unit fixture verifies instrumentation; this is not a Chrome
  // combat episode and does not claim real input, SF progression or art review.
  Object.assign(f,{state:'attack',moveKey:'SA3',move,face,x:1200,y:0,sf:15});
  globalThis.document={getElementById:()=>canvas};globalThis.OffscreenCanvas=Offscreen;
  globalThis.window={__app:{st,frame:1,cam:0,fx:{shake:0,parts:[]}},__snDraws:[],__snLayers:new Set()};
  t.after(()=>{for(const [k,v]of Object.entries(originals))Context.prototype[k]=v;Object.assign(globalThis,prior);});
  installGeometryCapture({widths:[.768*768]});
  const layer=new Offscreen(4096,2048),lc=layer.getContext('2d'),scale=backing/1920,index=4,eye=face>0?[511,263]:[207,281],dest=[-384*.768,-700*.768,768*.768,768*.768];
  const meta={timeline:{sfToDrawing:Array(move.total).fill(index)},attachments:{[index]:{eyes:eye}}};
  lc.matrix={a:1,b:0,c:0,d:1,e:400,f:700};lc.drawImage({width:9216,height:768},index*768,0,768,768,...dest);
  const drawBeam=(sf,alpha=1,fillMode='rgba',fillShift=0)=>{
    f.sf=sf;window.__snLaserStrokes=[];window.__snLaserFills=[];lc.globalAlpha=alpha;lc.matrix={a:face,b:0,c:0,d:1,e:400,f:700};
    const x=(eye[0]-384)*.768*face,y=(eye[1]-700)*.768;
    const hit=move.hits.find(h=>sf>=h.from&&sf<=h.to)||move.hits[0],start=Math.max(hit.box.x,x+24),top=-(hit.box.y+hit.box.h),bottom=-hit.box.y;
    lc.matrix={...lc.matrix,e:lc.matrix.e+fillShift};lc.fillStyle=fillMode==='hex'?'#ff3045':'rgba(255,28,50,0.18)';lc.globalAlpha=alpha*(fillMode==='hex'?.14:1);lc.beginPath();lc.moveTo(x,y);lc.lineTo(start,top);lc.lineTo(2440,top);lc.lineTo(2440,bottom);lc.lineTo(start,bottom);lc.closePath();lc.fill();lc.matrix={...lc.matrix,e:lc.matrix.e-fillShift};lc.globalAlpha=alpha;
    for(const [width,color]of [[16,'rgba(255,28,50,0.22)'],[8,'#ff3045'],[3,'#fff8ee']]){
      lc.lineWidth=width;lc.strokeStyle=color;lc.beginPath();lc.moveTo(x,y);lc.lineTo(2440,y);lc.stroke();
    }
  };
  drawBeam(15);let row=window.__snCapture();assert.throws(()=>assertActualLaser(row,meta,move),/actually composed native body/,'an offscreen draw without composition is not proof');
  c.matrix={a:scale,b:0,c:0,d:scale,e:0,f:0};c.drawImage(layer,0,0,4096,2048,800,230,4096,2048);
  for(const fillMode of ['rgba','hex'])for(const h of move.hits){drawBeam(h.from,1,fillMode);row=window.__snCapture();const proof=assertActualLaser(row,meta,move);assert.equal(proof.active,true);assert.equal(proof.strokes.length,3);assert.ok(Math.abs(proof.eyeWorld.x-(1200+(eye[0]-384)*.768))<.001);assert.equal(proof.edgeWorld.x,1200+face*2440);assert.equal(proof.strokes[0].layer,'offscreen-or-layer');assert.ok(Math.abs(proof.envelope.effectiveOpacity-(fillMode==='hex'?.14:.18))<1e-8);}
  drawBeam(15);row=window.__snCapture();
  // HUD/global shapes are really drawn but cannot be used as actor proof.
  c.matrix={a:scale,b:0,c:0,d:scale,e:0,f:0};c.fillStyle='#ff3045';c.beginPath();c.moveTo(0,0);c.lineTo(1920,0);c.lineTo(1920,80);c.closePath();c.fill();
  c.strokeStyle='#ff3045';c.lineWidth=8;c.beginPath();c.moveTo(0,0);c.lineTo(1920,0);c.stroke();
  row=window.__snCapture();assert.equal(row.laserFills.length,1,'HUD fills must not be serialized as actor volume');assert.equal(row.laserStrokes.length,3,'global strokes must not be serialized as actor laser');assertActualLaser(row,meta,move);
  drawBeam(15,1,'hex',30);const shifted=window.__snCapture();assert.equal(shifted.laserFills.length,0);assert.throws(()=>assertActualLaser(shifted,meta,move),/actual filled envelope/,'a shifted envelope must fail as absent');
  drawBeam(15);row=window.__snCapture();
  for(const [label,change,pattern]of [
    ['missing',r=>r.laserStrokes=[],/three layers/],
    ['origin',r=>r.laserStrokes[0].path[0].world.x+=1,/Laser origin/],
    ['edge',r=>r.laserStrokes[0].path[1].world.x+=8,/Laser edge/],
    ['cap',r=>r.laserStrokes[0].cap='round',/butt/],
    ['color',r=>r.laserStrokes[1].color='#00ff00',/#ff3045/],
    ['width',r=>r.laserStrokes[1].width=9,/9 !== 8/],
    ['invisible',r=>r.laserStrokes[0].effectiveAlpha=0,/nonzero alpha/],
    ['opaque',r=>r.laserStrokes[0].opaquePath=true,/Opaque Path2D/],
    ['envelope missing',r=>r.laserFills=[],/filled envelope/],
    ['envelope width',r=>r.laserFills[0].path[2].world.x+=face*5,/envelope vertex/],
    ['envelope height',r=>r.laserFills[0].path[3].world.y-=20,/envelope vertex/],
    ['envelope eye',r=>r.laserFills[0].path[0].world.y+=2,/envelope vertex/],
    ['envelope bow-tie bbox',r=>{const p=r.laserFills[0].path;[p[2],p[3]]=[p[3],p[2]];},/envelope vertex/],
    ['envelope invisible',r=>r.laserFills[0].effectiveAlpha=0,/envelope must actually compose/],
    ['envelope opaque',r=>r.laserFills[0].opaquePath=true,/Opaque filled/],
    ['envelope opaque red',r=>{r.laserFills[0].color='#ff3045';r.laserFills[0].effectiveAlpha=1;},/translucent red fill/],
    ['envelope wrong color',r=>r.laserFills[0].color='#00ff00',/translucent red fill/]
  ]){const bad=structuredClone(row);change(bad);assert.throws(()=>assertActualLaser(bad,meta,move),pattern,label);}
  for(const sf of [0,14,18,21,25,28,32,35,39,42,46,51,57,95]){
    drawBeam(sf);assert.throws(()=>assertActualLaser(window.__snCapture(),meta,move),/outside a core hit window/);
    window.__snLaserStrokes=[];assert.throws(()=>assertActualLaser(window.__snCapture(),meta,move),/envelope must not fill outside/);
    window.__snLaserFills=[];assert.equal(assertActualLaser(window.__snCapture(),meta,move).active,false);
  }
  drawBeam(15,0);assert.throws(()=>assertActualLaser(window.__snCapture(),meta,move),/nonzero alpha/);
  lc.globalAlpha=1;
  // Actual zero-alpha final composition is not a visible path, even when the
  // path itself has alpha one. No layer bookkeeping alone can make this pass.
  drawBeam(15);window.__snCompositions=[];c.globalAlpha=0;c.drawImage(layer,0,0,4096,2048,800,230,4096,2048);
  assert.throws(()=>assertActualLaser(window.__snCapture(),meta,move),/actually composed native body/);
});

test('review selection is exact, dynamic, intersects CLI and reports unknown/unpublished bindings',()=>{
  const catalog=attackCatalog(),keys=catalog.slice(0,3),review={actions:keys.map(i=>({character:i.id,action:i.action,direction:i.direction}))};
  const result=selectFamilyReview(catalog,review);assert.deepEqual(result.requested,keys);assert.deepEqual(result.unknown,[]);
  const first=keys[0],filtered=selectFamilyReview(catalog,review,{faces:[first.direction],keys:[first.key],variants:first.turbo?'turbo':'base'});assert.deepEqual(filtered.requested,[first]);
  assert.throws(()=>selectFamilyReview(catalog,{actions:[]}),/nonempty/);
  assert.throws(()=>selectFamilyReview(catalog,review,{heroes:['absent']}),/empty after CLI/);
  assert.throws(()=>selectFamilyReview(catalog,{actions:[review.actions[0],review.actions[0]]}),/Duplicate/);
  const unknown={character:'dney',action:'not-a-move',direction:'left'},extra=selectFamilyReview(catalog,{actions:[...review.actions,unknown]});assert.deepEqual(extra.unknown,[unknown]);
  const pending=selectFamilyReview([{...first,optInNow:false}],{actions:[review.actions[0]]});assert.equal(pending.requested[0].optInNow,false,'review existence must never promote a pending binding');
});

import {EventEmitter} from 'node:events';
import {monitorBrowserLifecycle,assertBrowserLifecycle} from '../../tools/validate-authored-attacks-browser.mjs';
test('browser lifecycle diagnostics preserve unexpected disconnect/crash as a global failure, not a pass',()=>{
  const exitCode=process.exitCode;
  try{
    const browser=new EventEmitter(),report={passed:true,failures:[]};monitorBrowserLifecycle(browser,report);
    browser.emit('disconnected');assert.equal(report.browserEvents[0].expected,false);assertBrowserLifecycle(report);assert.equal(report.passed,false);assert.equal(report.failures.length,1);
    const expectedBrowser=new EventEmitter(),expected={passed:true,failures:[],closingBrowser:true};monitorBrowserLifecycle(expectedBrowser,expected);expectedBrowser.emit('disconnected');assertBrowserLifecycle(expected);assert.equal(expected.passed,true);assert.equal(expected.failures.length,0);
    const crash={passed:true,failures:[],browserEvents:[{event:'page-crash'}]};assertBrowserLifecycle(crash);assert.equal(crash.passed,false);assert.equal(crash.failures.length,1);
  }finally{process.exitCode=exitCode;}
});

import {browserBoxes} from '../../tools/validate-authored-attacks-browser.mjs';
test('boxes defaults remain enabled and the explicit no flag disables overlays',()=>{assert.equal(browserBoxes(),true);assert.equal(browserBoxes('yes'),true);assert.equal(browserBoxes('no'),false);assert.throws(()=>browserBoxes('0'),/boxes=yes/);});

import {assertNativeCrouchHold,lowHoldBindings} from '../../tools/validate-authored-attacks-browser.mjs';
for(const face of [1,-1])for(const endpoint of [9,11])test(`[native low source] face${face} endpoint${endpoint}: real captured texture and local unit persist across skipped endpoint`,t=>{
  const previous={window:globalThis.window,document:globalThis.document,OffscreenCanvas:globalThis.OffscreenCanvas};
  class Context{constructor(canvas){this.canvas=canvas;this.matrix={a:1,b:0,c:0,d:1,e:1200,f:930};}getTransform(){return this.matrix;}drawImage(){}}
  const original=Context.prototype.drawImage,canvas={width:1920,height:1080},c=new Context(canvas);canvas.getContext=()=>c;
  const st=createMatch({chars:[ALL.chapuh,ALL.trunks],training:false,seed:73}),f=st.f[0];Object.assign(f,{x:1200,y:0,state:'attack',sf:27,moveKey:'2M',face});
  globalThis.OffscreenCanvas=undefined;globalThis.document={getElementById:()=>canvas};globalThis.window={__app:{st,frame:1,cam:0,fx:{shake:0,parts:[]}},__snDraws:[],__snLayers:new Set()};
  t.after(()=>{Context.prototype.drawImage=original;Object.assign(globalThis,previous);});installGeometryCapture({widths:[768*.768]});
  const source={width:9216,height:768},dest=[-384*.768,-700*.768,768*.768,768*.768],meta={timeline:{sfToDrawing:Array(30).fill(8)}};meta.timeline.sfToDrawing[29]=endpoint;
  c.drawImage(source,8*768,0,768,768,...dest);const reference=window.__snCapture();
  Object.assign(f,{state:'crouch',sf:0,moveKey:null});window.__snGeo=[];c.drawImage(source,endpoint*768,0,768,768,...dest);const held=window.__snCapture();
  const proof=assertNativeCrouchHold([held],reference,meta);assert.equal(proof.index,endpoint);assert.equal(held.geometry[0].sourceToken,reference.geometry[0].sourceToken);
  for(const [label,change,pattern]of [
    ['texture',r=>r.geometry[0].sourceToken='another-real-texture',/same texture/],
    ['rectangle',r=>r.geometry[0].dest[0]+=4,/stable local rectangle/],
    ['index',r=>r.geometry[0].index=0,/declared endpoint/],
    ['facing',r=>r.face=-face,/facing/],
    ['orientation',r=>r.geometry[0].matrixWorld[0]=-1,/orientation and scale/],
    ['legacy model',r=>r.geometry=[],/actual composed native endpoint/],
    ['attack residue',r=>r.core.fighters[0].moveKey='2M',/must not retain an attack/]
  ]){const bad=structuredClone(held);change(bad);assert.throws(()=>assertNativeCrouchHold([bad],reference,meta),pattern,label);}
  window.__snGeo=[];c.drawImage({width:9216,height:768},endpoint*768,0,768,768,...dest);const other=window.__snCapture();assert.notEqual(other.geometry[0].sourceToken,reference.geometry[0].sourceToken);assert.throws(()=>assertNativeCrouchHold([other],reference,meta),/same texture/,'a real different Canvas image object must receive a different token');
});

test('only-held domain follows approved low metadata, includes c2, and never hardcodes endpoint11',()=>{
  const current=lowHoldBindings();assert.ok(current.some(i=>i.key==='c2'));assert.ok(current.every(i=>i.optInNow));
  const sample={id:'dney',action:'golpe-c2',direction:'left'},catalog=[sample,{...sample,action:'golpe-5M'}],library={dney:{'golpe-c2':{left:{timeline:{endPosture:'crouch',sfToDrawing:[0,9]}}}}};
  assert.deepEqual(lowHoldBindings(catalog,library),[sample]);
});
for(const id of ['majis','dney'])for(const face of [1,-1])test(`[held c2 real core] ${id}/${face}: command input returns crouch with no attack clock`,()=>{
  const st=fixture(id,face,1000),trace=[];actuate(st,attackRecipe(id,'c2',face),logicalInput(),trace);
  for(let n=0;n<ALL[id].moves.c2.total+30&&st.f[0].state==='attack';n++)advance(st,logicalInput({y:-1}),logicalInput(),trace);
  assert.equal(st.f[0].state,'crouch');assert.equal(st.f[0].sf,0);assert.equal(st.f[0].moveKey,null);
  for(let n=0;n<8;n++)advance(st,logicalInput({y:-1}),logicalInput(),trace);assert.equal(st.f[0].sf,8);advance(st,logicalInput(),logicalInput(),trace);assert.equal(st.f[0].state,'idle');
});

import {selectInteractionPrograms,assertInteractionInitialDraw} from '../../tools/validate-authored-attacks-browser.mjs';
test('CPU defaults require native initial art; explicit legacy flag exercises mechanics without promoting pending art',()=>{
  const native=interactionPlan('chapuh',1,'cancel-hit-S'),legacy=interactionPlan('chapuh',-1,'cancel-hit-S'),library={chapuh:{'golpe-5M':{right:{}}}};
  const normal=selectInteractionPrograms([native,legacy],false,library);assert.equal(normal.plan.length,1);assert.equal(normal.plan[0].legacyInitial,false);assert.equal(normal.pending[0].mechanicsIncluded,false);
  const extra=selectInteractionPrograms([native,legacy],true,library);assert.equal(extra.plan.length,2);assert.equal(extra.plan[1].legacyInitial,true);assert.equal(extra.pending[0].artCertified,false);assert.equal(extra.pending[0].mechanicsIncluded,true);
});
test('CPU legacy initial proof requires an actual composed legacy body and rejects native or missing evidence',()=>{
  const row={renderShake:0,position:[{x:1200,y:0}],camera:0,sf:2,geometry:[],legacy:[{root:{x:1200,y:930},index:0,sourceToken:'legacy-1',composited:true}]};
  const proof=assertInteractionInitialDraw(row,{legacyInitial:true});assert.equal(proof.artCertified,false);assert.equal(proof.legacy,true);
  assert.throws(()=>assertInteractionInitialDraw({...row,legacy:[]},{legacyInitial:true}),/actually compose/);
  assert.throws(()=>assertInteractionInitialDraw({...row,legacy:[{...row.legacy[0],composited:false}]},{legacyInitial:true}),/actually compose/);
  const native={root:{x:1200,y:930},index:4,sourceToken:'native-1',composited:true};assert.throws(()=>assertInteractionInitialDraw({...row,geometry:[native]},{legacyInitial:true}),/masquerade as native/);
  assert.equal(assertInteractionInitialDraw({...row,geometry:[native],legacy:[]},{legacyInitial:false},{timeline:{sfToDrawing:[0,1,4]}}).native,true);
  assert.throws(()=>assertInteractionInitialDraw(row,{legacyInitial:false},{timeline:{sfToDrawing:[0,1,4]}}),/approved action must really draw native/);
});


import {freshCrouchMetadata,assertFreshCrouchPosture} from '../../tools/validate-authored-attacks-browser.mjs';
test('fresh native posture selection is facing-specific and retains the absent-metadata legacy path',()=>{
  const meta={pack:'posture-right'};assert.equal(freshCrouchMetadata('majis','right',{majis:{agachar:{right:meta}}}),meta);assert.equal(freshCrouchMetadata('majis','left',{majis:{agachar:{right:meta}}}),null);
});
test('fresh crouch proves the approved posture source at real start/end; it cannot replace an attack lowhold',()=>{
  const meta={runtimeScale:.768,timeline:{sfToDrawing:Array.from({length:12},(_,i)=>i)}},base={state:'crouch',face:1,renderShake:0,camera:0,position:[{x:1200,y:0}],core:{fighters:[{moveKey:null}]},legacy:[]};
  const draw=index=>({root:{x:1200,y:930},index,composited:true,sourceToken:'posture-source',sourceWidth:9216,dest:[-384*.768,-700*.768,768*.768,768*.768],matrixWorld:[1,0,0,1,1200,930]});
  const rows=[{...base,sf:0,geometry:[draw(0)]},{...base,sf:12,geometry:[draw(11)]}];assert.equal(assertFreshCrouchPosture(rows,'majis',meta).native,true);
  const ref={...base,state:'attack',sf:29,geometry:[{...draw(11),sourceToken:'attack-source'}]},attackMeta={timeline:{sfToDrawing:Array(30).fill(11)}};assert.throws(()=>assertNativeCrouchHold([rows[1]],ref,attackMeta),/same texture/,'a new posture descent cannot replace the held attack texture');
  const bad=structuredClone(rows);bad[1].geometry[0].sourceToken='another-posture';assert.throws(()=>assertFreshCrouchPosture(bad,'majis',meta),/stable posture texture/);
  const legacy=[{...base,sf:0,geometry:[],legacy:[{root:{x:1200,y:930},index:0,composited:true}]},{...base,sf:12,geometry:[],legacy:[{root:{x:1200,y:930},index:expectedLegacyCrouchIndex('majis'),composited:true}]}];assert.equal(assertFreshCrouchPosture(legacy,'majis',null).legacy,true);assert.throws(()=>assertFreshCrouchPosture(legacy,'majis',meta),/native posture must actually draw/);
});

import {expectedLegacyCrouchIndex} from '../../tools/validate-authored-attacks-browser.mjs';

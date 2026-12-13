import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {HEROES,BOSSES,ALL} from '../src/data/characters/index.js';
import {SYS} from '../src/data/system.js';
import {createMatch,step,makeRng} from '../src/core/match.js';
import {createBrain,aiInput} from '../src/core/ai.js';
import {EMPTY_INPUT,newBuffer,feed} from '../src/core/input.js';
import {startMove} from '../src/core/fighter.js';
import {createRunner,runnerInput,createTracker,trackCombo} from '../src/core/combos.js';
import {COMBOS} from '../src/data/combos.js';
import {createDevices,readInput,readInputFrom} from '../src/ui/devices.js';

const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT=path.join(ROOT,'artifacts/combat-fixes/lab');fs.mkdirSync(OUT,{recursive:true});
const save=(name,data)=>fs.writeFileSync(path.join(OUT,name+'.json'),JSON.stringify(data,null,2));
const raw=x=>({...EMPTY_INPUT,...x});
const neutral=new Set(['idle','walk','crouch','run','runstop','guard']);

// Separate RNG per player, delayed visual observations, no direct move invocation.
// These are bounded scripted opponents, not a model of human skill or enjoyment.
function playerBot(style,seed){
 const rnd=makeRng(seed),history=[],queue=[];
 const lag={pressure:12,zone:16,defense:18}[style];
 let wait=0,held=EMPTY_INPUT;
 return(st,side)=>{
  const me=st.f[side],op=st.f[1-side];
  const view=f=>({x:f.x,y:f.y,face:f.face,state:f.state,key:f.moveKey,sf:f.sf,connected:f.connected,super:f.super,res:{...f.res}});
  history.push({me:view(me),op:view(op)});if(history.length>lag+1)history.shift();
  if(st.phase!=='fight'){queue.length=0;return EMPTY_INPUT;}
  if(queue.length)return queue.shift();
  if(history.length<=lag)return EMPTY_INPUT;
  const v=history[0],m=v.me,o=v.op,toward=Math.sign(o.x-m.x)||m.face,dist=Math.abs(o.x-m.x),moves=me.ch.moves;
  const press=(key)=>{
   if(!moves[key])return EMPTY_INPUT;
   let x=0,y=0,b=key.at(-1);
   if(key==='SA1'){b='X';y=-1;}else if(key==='SA3')b='X';else if(key==='throw')b='T';
   else {if(['2','3'].includes(key[0]))y=-1;if(['6','3'].includes(key[0]))x=toward;if(key[0]==='4')x=-toward;}
   queue.push(raw({x,y}),raw({x,y,[b]:1}),raw({x,y,[b]:1}));return queue.shift();
  };
  if(wait-->0)return held;
  wait=4+Math.floor(rnd()*5);held=EMPTY_INPUT;
  if(m.state==='air')return press(o.y>m.y+150?'jM':'jH');
  if(m.state==='attack'){
   if(m.key==='2S'&&me.ch.id==='dney'&&m.res.ammo<6){held=raw({y:-1,S:1});wait=8;return held;}
   if(m.connected==='hit'||m.connected==='block'){
    const move=moves[m.key];
    if(m.connected==='hit'&&m.super>=1000&&move?.cancel.includes('super'))return press(m.super>=3000?'SA3':'SA1');
    if(move?.btn==='L')return press('5M');
    if(move?.btn==='M')return press('5H');
    if(move?.type==='normal')return press('6S');
   }
   return EMPTY_INPUT;
  }
  if(!neutral.has(m.state))return EMPTY_INPUT;
  const threat=o.state==='attack'&&dist<((op.ch.moves[o.key]?.range)||300)+80;
  if(threat&&rnd()<(style==='defense'?.9:style==='zone'?.65:.35)){
   const guard=op.ch.moves[o.key]?.hits[0]?.guard;
   held=raw({x:-toward,y:guard==='high'||o.y>0?0:-1});wait=8;return held;
  }
  if(m.super>=3000&&dist<900&&rnd()<.3)return press('SA3');
  if(me.ch.id==='dney'&&m.res.ammo===0&&dist>300)return press('2S');
  if(dist<175&&rnd()<(style==='defense'?.35:.12))return press('throw');
  if(o.y>100&&dist<400)return press('2H');
  const target=style==='zone'?650:style==='defense'?330:190;
  if(style==='zone'&&dist>400&&dist<1300){
   const choices=['5S','6S'].filter(k=>moves[k]&&(moves[k].spawn.length||moves[k].range>dist-70));
   if(choices.length)return press(choices[Math.floor(rnd()*choices.length)]);
  }
  if(dist<350&&rnd()<.8){
   const choices=['5L','2L','5M','2M','5H','6S'].filter(k=>moves[k]&&moves[k].range+65>=dist);
   if(choices.length)return press(choices[Math.floor(rnd()*choices.length)]);
  }
  if(dist>target+70){held=raw({x:toward,y:rnd()<.09?1:0});wait=8;}
  else if(dist<target-100){held=raw({x:-toward,y:style==='defense'?-1:0});wait=6;}
  else if(style==='defense'){held=raw({x:-toward,y:-1});wait=5;}
  return held;
 };
}

function duel(a,b,seed,cohort,{dmgMul=[1,1],level=1}={}){
 const st=createMatch({chars:[a,b],seed,dmgMul});
 const bots=cohort==='cpu'?[createBrain(level),createBrain(level)]:[playerBot(cohort,seed*2),playerBot(cohort,seed*2+1)];
 const uses=[{},{}],damage=[0,0],hits=[0,0],blocks=[0,0],maxCombo=[0,0],maxComboDamage=[0,0],rounds=[];
 let frames=0,freezes=0,invalid=false;
 for(;frames<30000&&st.phase!=='over';frames++){
  const ins=bots.map((br,i)=>cohort==='cpu'?aiInput(st,i,br):br(st,i));
  if(st.freeze>0||st.f.some(f=>f.hitstop>0))freezes++;
  step(st,...ins);
  for(const e of st.events){
   if(e.t==='move')uses[e.side][e.key]=(uses[e.side][e.key]||0)+1;
   if(e.t==='hit'){damage[e.side]+=e.dmg;hits[e.side]++;maxCombo[e.side]=Math.max(maxCombo[e.side],e.combo);maxComboDamage[e.side]=Math.max(maxComboDamage[e.side],st.f[1-e.side].comboDmg);}
   if(['block','perfect'].includes(e.t))blocks[e.side]++;
  }
  if(st.phase==='ko'&&st.pf===0)rounds.push({winner:st.roundWinner,timeout:st.timer<=0,hp:st.f.map(f=>f.hp),remaining:st.timer});
  if(st.f.some(f=>![f.hp,f.x,f.y,f.super,f.ginga].every(Number.isFinite))){invalid=true;break;}
 }
 return{a:a.id,b:b.id,seed,cohort,level:cohort==='cpu'?level:null,dmgMul,winner:st.winner==null?null:st.f[st.winner].ch.id,winnerSide:st.winner,completed:st.phase==='over',invalid,frames,freezes,rounds,damage,hits,blocks,maxCombo,maxComboDamage,uses};
}

function tournaments(){
 const matches=[];
 const cohorts=[['cpu',0,8],['cpu',1,8],['cpu',2,8],['pressure',1,4],['zone',1,4],['defense',1,4]];
 for(const[cohort,level,seeds]of cohorts){
  for(let a=0;a<HEROES.length;a++)for(let b=a+1;b<HEROES.length;b++)for(let s=0;s<seeds;s++)for(const reverse of [false,true]){
   const chars=reverse?[HEROES[b],HEROES[a]]:[HEROES[a],HEROES[b]];
   matches.push(duel(...chars,83003+s*101+a*401+b*911,cohort,{level}));
  }
  console.log(JSON.stringify({cohort,level,matches:matches.length}));
  // Final report retains the full paired tournament.
 }
 // Same-character controls help expose side order artifacts without a matchup confound.
 const mirrors=[];
 for(const ch of HEROES)for(let s=0;s<16;s++)mirrors.push(duel(ch,ch,61001+s*113,'cpu',{level:1}));
 save('torneios',{method:'Equal damage; best of three; paired seeds and reversed player slots. cpu is existing privileged AI; player styles use 12/16/18-frame delayed observations and physical logical inputs only. Scripted policies are bounded and do not estimate human balance. Each level/style is analyzed separately.',matches,mirrors});
 console.log(JSON.stringify({done:matches.length,mirrors:mirrors.length}));
}

function campaign(){
 const matches=[];
 for(let difficulty=0;difficulty<SYS.DIFFICULTY.length;difficulty++){
  const d=SYS.DIFFICULTY[difficulty];
  for(const hero of HEROES)for(const boss of BOSSES)for(let s=0;s<4;s++){
   const seed=93203+s*101+BOSSES.indexOf(boss)*911;
   // Identical player strength, actual opponent level and campaign multipliers.
   const st=createMatch({chars:[hero,boss],seed,dmgMul:d.bossDmg});const brains=[createBrain(1),createBrain(d.level)];
   let frames=0;const rounds=[];
   for(;frames<30000&&st.phase!=='over';frames++){
    step(st,aiInput(st,0,brains[0]),aiInput(st,1,brains[1]));
    if(st.phase==='ko'&&st.pf===0)rounds.push({winner:st.roundWinner,timeout:st.timer<=0});
   }
   matches.push({difficulty:d.name,hero:hero.id,boss:boss.id,seed,winner:st.winner,completed:st.phase==='over',frames,rounds});
  }
  console.log(JSON.stringify({difficulty:d.name,matches:matches.length}));
 }
 save('campanha',{method:'4 identical seeds per encounter/difficulty, player CPU level1, opponent actual difficulty, actual campaign multipliers; no estimate of human difficulty.',settings:SYS.DIFFICULTY,matches});
}

function moveProbe(ch,key,{gap=175,side=0,guard=null,turbo=false,corner=false,ammo=null}={}){
 const chars=side?[ALL.franco,ch]:[ch,ALL.franco],st=createMatch({chars,seed:1});st.phase='fight';
 const f=st.f[side],o=st.f[1-side];
 f.x=side?1600:1000;o.x=f.x+(side?-gap:gap);f.face=side?-1:1;o.face=-f.face;
 if(corner){o.x=side?110:2490;f.x=o.x-f.face*gap;}
 f.super=3000;f.ginga=6000;if(ammo!==null)f.res.ammo=ammo;
 if(ch.moves[key].air){f.y=120;f.state='air';}
 const started=startMove(st,f,key,{turbo}),cost={super:3000-f.super,ginga:6000-f.ginga};
 const events=[];let damage=0,chip=0,maxCombo=0,maxComboDmg=0;
 for(let t=0;t<1000&&st.phase==='fight';t++){
  const before=o.hp,inp=guard?raw({x:f.face,y:guard==='low'?-1:0}):EMPTY_INPUT;
  step(st,...(side?[inp,EMPTY_INPUT]:[EMPTY_INPUT,inp]));
  const dealt=st.events.filter(e=>e.t==='hit'&&e.side===side).reduce((s,e)=>s+e.dmg,0);
  damage+=dealt;chip+=Math.max(0,before-o.hp-dealt);
  maxCombo=Math.max(maxCombo,o.comboHits);maxComboDmg=Math.max(maxComboDmg,o.comboDmg);
  for(const e of st.events)if(['hit','block','perfect','grab','spawn','ko'].includes(e.t))events.push({t:e.t,frame:st.frame,key:e.key,dmg:e.dmg,combo:e.combo});
 }
 return{started,cost,damage,chip,maxCombo,maxComboDmg,hits:events.filter(e=>e.t==='hit').length,blocks:events.filter(e=>e.t==='block').length,firstContact:events[0]?.frame??null,events};
}

function probes(){
 const moves=[],combos=[];
 for(const ch of HEROES)for(const[key,m]of Object.entries(ch.moves))for(const turbo of [false,...(m.turbo?[true]:[])]){
  const entry={id:ch.id,key,turbo,name:m.name,startup:m.startup,total:m.total,range:m.range,scenarios:[]};
  for(const gap of [160,280,500,900,1400])entry.scenarios.push({gap,side:0,...moveProbe(ch,key,{gap,turbo})});
  for(const side of [0,1])for(const guard of [null,'stand','low'])for(const corner of [false,true])entry.scenarios.push({gap:175,side,guard,corner,...moveProbe(ch,key,{side,guard,corner,turbo})});
  moves.push(entry);
 }
 // A held guard after the opening hit catches actual gaps, not merely ordered move events.
 for(const ch of HEROES)for(const combo of COMBOS[ch.id])for(const target of HEROES)for(const side of [0,1])for(const gap of [160,175,240]){
  const chars=side?[target,ch]:[ch,target];const st=createMatch({chars,seed:3});st.phase='fight';
  const me=st.f[side],foe=st.f[1-side];me.x=side?1500:1000;foe.x=me.x+(side?-gap:gap);me.face=side?-1:1;foe.face=-me.face;me.super=3000;
  const runner=createRunner(combo,side),tracker=createTracker(combo,side),events=[];let opened=false,gapFrames=0,peakCombo=0,peakDamage=0;
  let finishedAt=null;
  for(let t=0;t<700&&st.phase==='fight';t++){
   if(opened&&!tracker.done&&neutral.has(foe.state)&&!foe.hitstop&&!st.freeze)gapFrames++;
   const input=runnerInput(runner,st),guard=opened?raw({G:1,y:foe.buf.down?-1:0}):EMPTY_INPUT;
   step(st,...(side?[guard,input]:[input,guard]));
   if(!tracker.done)trackCombo(tracker,st);
   if(tracker.done&&finishedAt===null)finishedAt=t;
   for(const e of st.events)if(e.t==='hit'&&e.side===side){opened=true;events.push({frame:st.frame,key:e.key,dmg:e.dmg,combo:e.combo});}
   peakCombo=Math.max(peakCombo,foe.comboHits);peakDamage=Math.max(peakDamage,foe.comboDmg);
   if(finishedAt!==null&&t-finishedAt>160&&neutral.has(me.state)&&foe.comboHits===0)break;
  }
  combos.push({id:ch.id,name:combo.name,target:target.id,side,gap,completed:tracker.done,reached:tracker.best,steps:combo.steps.length,hits:events.length,peakCombo,peakDamage,gapFrames,events});
 }
 save('golpes',{method:'Synthetic isolation; direct start with full meters, fresh resources, fixed dummy Franco. Events measure actual damage including scaling/guts; spawn/setups may need followup. Not player-input latency.',moves});
 save('combos',{method:'Actual logical inputs via combo runner, real nontraining HP and geometry, all 8 hero targets, both slots, 3 separations. Dummy holds guard after opening hit to expose recoverable gaps. Runner is frame-aware, not a human bot.',combos});
 console.log(JSON.stringify({moves:moves.length,probes:moves.reduce((s,m)=>s+m.scenarios.length,0),combos:combos.length,passed:combos.filter(c=>c.completed).length}));
}

function response(){
 const tests=[],details={};
 for(const ch of HEROES)for(const side of [0,1])for(const [action,inp]of Object.entries({L:{L:1},M:{M:1},H:{H:1},S:{S:1},throw:{T:1},super:{X:1},jump:{y:1},walk:{x:side?-1:1}})){
  const st=createMatch({chars:side?[ALL.franco,ch]:[ch,ALL.franco],seed:1});st.phase='fight';const f=st.f[side];f.super=3000;
  const x=f.x;let changed=null,firstHit=null,key=null;
  for(let t=1;t<=150;t++){
   step(st,...(side?[EMPTY_INPUT,raw(t===1?inp:{})]:[raw(t===1?inp:{}),EMPTY_INPUT]));
   if(changed===null&&(f.state!=='idle'||f.x!==x)){changed=t;key=f.moveKey;}
   if(firstHit===null&&st.events.some(e=>e.t==='hit'&&e.side===side))firstHit=t;
  }
  tests.push({id:ch.id,side,action,responseTicks:changed,key,firstHitAtStartGap:firstHit});
 }
 const recovery=[];
 for(const state of ['hitstun','blockstun','wakeup','land'])for(let early=0;early<=10;early++){
  const st=createMatch({chars:[ALL.franco,ALL.belga],seed:1});st.phase='fight';const f=st.f[0];
  f.state=state;f.stun=15;f.sf=0;f.landFrames=15;
  const duration=state==='wakeup'?SYS.KNOCKDOWN.wakeup:15;let pressedAt=duration-early,moveAt=null;
  for(let t=1;t<=40;t++){step(st,raw(t===pressedAt?{L:1}:{}));if(f.moveKey==='5L'&&moveAt===null)moveAt=t;}
  recovery.push({state,early,pressedAt,moveAt});
 }
 // Minimal real keyboard-event pipeline: tap entirely before the next simulation sample.
 const target=new EventTarget(),d=createDevices(target);
 const key=(type,code)=>{const e=new Event(type);Object.defineProperty(e,'code',{value:code});target.dispatchEvent(e);};
 key('keydown','KeyJ');key('keyup','KeyJ');
 const sampled=readInput(d),versusTarget=new EventTarget(),versusDevices=createDevices(versusTarget);
 for(const type of ['keydown','keyup']){const e=new Event(type);Object.defineProperty(e,'code',{value:'KeyJ'});versusTarget.dispatchEvent(e);}
 details.shortTap={eventPressStored:!!d.pressed.L,logical:sampled.L,versusLogical:readInputFrom(versusDevices,'kb').L};
 const st=createMatch({chars:[ALL.franco,ALL.belga],seed:1});st.phase='fight';step(st,sampled);details.shortTap.stateAfterSample=st.f[0].state;
 const held=newBuffer();feed(held,raw({G:1}),1,true);for(let i=0;i<15;i++)feed(held,raw({G:1}),1,true);
 details.frozenGuard={heldTicks:held.gHeld,perfectWindow:SYS.GINGA.perfectWindow,pressAge:held.press.G};
 // Buffer age is paused in hitstop, but held guard duration is not.
 const overspend=createMatch({chars:[ALL.franco,ALL.belga],seed:1});overspend.phase='fight';overspend.f[0].ginga=1;
 step(overspend,raw({G:1,S:1}));details.turboDebt={startingGinga:1,turboCost:SYS.GINGA.turbo,move:overspend.f[0].moveKey,turbo:overspend.f[0].move?.isTurbo,burnout:overspend.f[0].burnout};
 // Measure the ammo dependence of the one-stock super.
 details.dneySA1=[0,1,3,6].map(ammo=>({ammo,...moveProbe(ALL.dney,'SA1',{ammo,gap:500})}));
 save('responsividade',{method:'Core tick response excludes device scan, OS, display, browser scheduling and animation startup. Keyboard EventTarget reproduces actual devices.js handlers.',tests,recovery,details});
 console.log(JSON.stringify({inputCases:tests.length,recoveryCases:recovery.length,details}));
}

const mode=process.argv[2]||'response';
if(mode==='tournaments')tournaments();else if(mode==='campaign')campaign();else if(mode==='probes')probes();else response();

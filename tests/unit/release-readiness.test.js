import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from '../helpers/inert-app.js';
import {loadPreferences,savePreferences} from '../../src/ui/preferences.js';
import {loadProgress,saveCleared,createRun,readSeenScenes} from '../../src/ui/story.js';
import {storageStatus} from '../../src/ui/storage.js';
import {pollPad} from '../../src/ui/devices.js';
const replace=(t,name,value)=>{const old=Object.getOwnPropertyDescriptor(globalThis,name);Object.defineProperty(globalThis,name,{configurable:true,value});t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);};
test('denied storage getter cannot prevent defaults or session progress',t=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('Denied','SecurityError');}});t.after(()=>old?Object.defineProperty(globalThis,'localStorage',old):delete globalThis.localStorage);
 assert.doesNotThrow(()=>loadPreferences());assert.doesNotThrow(()=>readSeenScenes());
 const run=createRun('franco');saveCleared(run);assert.equal(loadProgress().franco,1);assert.equal(storageStatus().persistent,false);
});
test('failed writes retain campaign resume, gallery progress and preferences; new saves recover',t=>{
 const{app}=setup(t);const write=localStorage.setItem.bind(localStorage);localStorage.setItem=()=>{throw new DOMException('Quota','QuotaExceededError');};
 app.mode='story';app.hero=0;app.startStory();app.foe=app.foes.find(c=>c?.id==='zanata');app.startFight();app.st.phase='over';app.st.winner=0;app.overT=101;app.tick();
 assert.equal(app.progress.franco,1);app.screen='title';app.startStory();assert.equal(app.story.chapter,1);assert.equal(loadProgress().franco,1);
 savePreferences({reducedEffects:true});assert.equal(loadPreferences().reducedEffects,true);assert.equal(storageStatus().persistent,false);
 localStorage.setItem=write;savePreferences({reducedEffects:true});saveCleared(app.story);assert.equal(loadProgress().franco,2);
});
test('assigned disconnect freezes match; other player cannot resume; a replacement gets only the missing slot',t=>{
 const{app,devices}=setup(t);let pads=[];replace(t,'navigator',{getGamepads:()=>pads});
 const pad=(index,id)=>({index,id,connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))});
 pads=[pad(0,'First'),pad(1,'Second')];pollPad(devices);app.mode='vs2';app.slots=[0,1];app.startFight();app.st.phase='fight';const before=app.st.frame;
 pads=[pads[1]];pollPad(devices);devices.pressed.ok=true;app.tick();assert.equal(app.paused,true);assert.equal(app.st.frame,before);assert.equal(app.missingControllers.length,1);
 devices.pressed.back=true;app.tick();assert.equal(app.paused,true);
 pads=[pad(2,'Replacement'),pads[0]];pads[0].buttons[0].pressed=true;pollPad(devices);app.tick();assert.deepEqual(app.slots,[2,1]);assert.equal(app.missingControllers.length,0);assert.equal(app.paused,true);
 devices.pressed.ok=true;app.tick();assert.equal(app.paused,false);
});
test('unassigned pad disconnect cannot interrupt a keyboard match',t=>{
 const{app,devices}=setup(t);replace(t,'navigator',{getGamepads:()=>[]});devices.pads[4]={id:'Unused',now:{}};app.mode='training';app.p1src='kb';app.foe=app.foes[1];app.startFight();app.st.phase='fight';pollPad(devices);app.tick();assert.equal(app.paused,false);
});
test('recovering storage merges progress written by another tab',()=>{
 const map=new Map();let blocked=true;const store={getItem:k=>map.get(k)??null,setItem(k,v){if(blocked)throw Error('Quota');map.set(k,v);}};
 saveCleared(createRun('franco'),store);map.set('sn-historia',JSON.stringify({belga:3}));blocked=false;saveCleared(createRun('franco'),store);
 assert.deepEqual(JSON.parse(map.get('sn-historia')),{belga:3,franco:1});
});
test('loss during VS is detected before the first match step',t=>{
 const{app,devices}=setup(t);let list=[{index:0,id:'First',connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))}];replace(t,'navigator',{getGamepads:()=>list});pollPad(devices);
 app.mode='vs2';app.slots=[0,'kb'];app.screen='vs';list=[];pollPad(devices);app.tick();app.startFight();const n=app.st.frame;app.tick();assert.equal(app.paused,true);assert.equal(app.st.frame,n);assert.equal(app.missingControllers[0].index,0);
});
test('recovering checkpoint writes preserve another tab and pending deletions',async()=>{
 const{saveCheckpoint,clearCheckpoint,resumeRun}=await import('../../src/ui/story.js');const map=new Map();let blocked=true;const storage={getItem:k=>map.get(k)??null,setItem(k,v){if(blocked)throw Error('Quota');map.set(k,v);}};
 const a=createRun('franco');a.continues=2;saveCheckpoint(a,storage);const b=createRun('belga');b.continues=4;map.set('sn-historia-checkpoints',JSON.stringify({belga:{version:2,chapter:0,idx:0,continues:4,route:'bosses'}}));blocked=false;saveCheckpoint(a,storage);
 assert.equal(resumeRun('belga',{},'bosses',storage).continues,4);assert.equal(resumeRun('franco',{},'bosses',storage).continues,2);
 blocked=true;clearCheckpoint('franco',storage);blocked=false;saveCheckpoint(b,storage);const all=JSON.parse(map.get('sn-historia-checkpoints'));assert.equal(all.franco,undefined);assert.equal(all.belga.continues,4);
});

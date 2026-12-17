import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFighterAudioCues} from '../../src/ui/fighter-audio-cues.js';
import {HEROES} from '../../src/data/characters/index.js';
import {createMatch,step} from '../../src/core/match.js';
import {EMPTY_INPUT} from '../../src/core/input.js';
const [majis,belga]=['majis','belga'].map(id=>HEROES.find(h=>h.id===id));
function practice(chars){const st=createMatch({chars,seed:1,training:true});st.phase='fight';const cues=createFighterAudioCues();cues(st);return{st,cues};}
test('Majis attacks and projectiles are silent on release; only confirmed freeze has a quiet status accent',()=>{
 const{st,cues}=practice([majis,belga]);
 for(let i=0;i<3;i++){
  const sounds=[];
  for(let n=0;n<80;n++){step(st,n?EMPTY_INPUT:{...EMPTY_INPUT,S:1});const frame=cues(st);if(frame.length)assert.ok(st.events.some(e=>e.t==='freeze'));sounds.push(...frame);}
  assert.deepEqual(sounds.map(c=>c.clip),i===2?['tremor-lock']:[]);
 }
});
test('missed Power Chord and blocked Riff do not emit offensive launch/impact accents',()=>{
 const{st,cues}=practice([majis,belga]);st.f[0].x=750;st.f[1].x=1600;const heard=[];
 for(let n=0;n<60;n++){step(st,n?EMPTY_INPUT:{...EMPTY_INPUT,x:1,S:1});heard.push(...cues(st));}
 assert.deepEqual(heard,[]);
 st.f[0].x=1050;st.f[1].x=1590;
 for(let n=0;n<64;n++){step(st,n?EMPTY_INPUT:{...EMPTY_INPUT,S:1},{...EMPTY_INPUT,G:1});heard.push(...cues(st));}
 assert.deepEqual(heard,[]);
});
test('Belga has no percussion loop in either single or mirror fights; max BPM accent requires a hit',()=>{
 const{st,cues}=practice([belga,belga]);st.f[0].res.bpm=3;st.f[1].res.bpm=3;
 for(let n=0;n<600;n++){st.frame++;st.events=[];assert.deepEqual(cues(st),[]);}
 st.f[0].res.bpm=4;st.events=[{t:'hit',side:0}];assert.deepEqual(cues(st).map(c=>c.clip),['belga-hat']);st.events=[];assert.deepEqual(cues(st),[]);
 st.f[1].res.bpm=4;assert.deepEqual(cues(st),[]);st.events=[{t:'trainingReset'}];assert.deepEqual(cues(st),[]);
});

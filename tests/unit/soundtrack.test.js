import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHARACTER_TRACKS, createSoundtrackQueue, createSoundtrackPlayer, soundtrackDuck, SOUNDTRACK_GAIN } from '../../src/ui/soundtrack.js';
const take=(q,n)=>Array.from({length:n},()=>q());
test('all nine artists have the requested primary, and story cycles only their own songs',()=>{
 const primary={mdep:'controle',dney:'money-talk',belga:'milagre',majis:'7x7',ryuchi:'traje-novo',chapuh:'interfere',trunks:'on-the-radar',franco:'fujifilm',cica:'ser-a-cica'};
 for(const [hero,id] of Object.entries(primary)){
  const tracks=take(createSoundtrackQueue({mode:'story',hero,opponent:'majis'}),6);
  assert.equal(tracks[0].id,id);assert.ok(tracks.every(t=>t.owner===hero));
 }
 assert.deepEqual(take(createSoundtrackQueue({mode:'story',hero:'majis'}),4).map(t=>t.id),['7x7','bpp','7x7','bpp']);
 assert.deepEqual(take(createSoundtrackQueue({mode:'story',hero:'ryuchi'}),3).map(t=>t.id),['traje-novo','fala-pra-mim','traje-novo']);
 assert.deepEqual(take(createSoundtrackQueue({mode:'story',hero:'trunks'}),3).map(t=>t.id),['on-the-radar','terapia','on-the-radar']);
});
test('both versus modes draw either starting artist, then alternate opponents and each artist repertoire',()=>{
 for(const mode of ['versus','vs2']){
  const a=take(createSoundtrackQueue({mode,hero:'majis',opponent:'ryuchi'},()=>0),5);
  assert.deepEqual(a.map(t=>t.id),['7x7','traje-novo','bpp','fala-pra-mim','7x7']);
  assert.equal(createSoundtrackQueue({mode,hero:'majis',opponent:'ryuchi'},()=>.99)().owner,'ryuchi');
 }
});
test('mirror matches do not repeat a primary twice; bosses and future unmapped artists are safe',()=>{
 assert.deepEqual(take(createSoundtrackQueue({mode:'versus',hero:'majis',opponent:'majis'}),3).map(t=>t.id),['7x7','bpp','7x7']);
 assert.ok(take(createSoundtrackQueue({mode:'versus',hero:'cica',opponent:'djabo'}),3).every(t=>t.id==='ser-a-cica'));
 assert.equal(createSoundtrackQueue({mode:'story',hero:'unknown'})(),null);
});
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function setup(){
 const calls=[],listeners={};let count=0,reject=false;
 const param={value:0,cancelScheduledValues(t){calls.push(['cancel',t]);},setTargetAtTime(v,t,tau){this.value=v;calls.push(['gain',v,t,tau]);}};
 const media={preload:null,currentTime:0,duration:90,src:'',paused:true,addEventListener(k,fn){listeners[k]=fn;},load(){calls.push(['load',this.src]);this.currentTime=0;},play(){calls.push(['play']);if(reject)return Promise.reject(Error('blocked'));this.paused=false;return Promise.resolve();},pause(){this.paused=true;},getAttribute(){return this.src;}};
 const node={connect(n){return n;}};const a={currentTime:1,destination:{},createMediaElementSource(){return node;},createGain(){return{gain:param,...node};}};
 const player=createSoundtrackPlayer({context:()=>a,createMedia:()=>{count++;return media;},random:()=>0});
 player.configure(Object.fromEntries(Object.values(CHARACTER_TRACKS).flat().map(id=>[id,{url:id+'.m4a'}])));
 return {player,media,calls,listeners,count:()=>count,reject:v=>reject=v};
}
test('no eager media until a gesture, one element, ended really advances, chapter changes preserve position',async()=>{
 const s=setup(),p=s.player;p.select({mode:'story',hero:'majis'});p.setActive(true);
 assert.equal(s.count(),0);p.unlock();await flush();assert.equal(s.media.src,'7x7.m4a');assert.equal(s.media.preload,'none');assert.equal(p.status().playing,true);
 s.media.currentTime=43;p.select({mode:'story',hero:'majis',opponent:'chupetinha'});assert.equal(s.media.currentTime,43);
 s.listeners.ended();await flush();assert.equal(s.media.src,'bpp.m4a');assert.equal(s.count(),1);
});
test('versus completion changes artist; pause, mute and zero music volume preserve song position',async()=>{
 const s=setup(),p=s.player;p.select({mode:'vs2',hero:'majis',opponent:'trunks'});p.setActive(true);p.unlock();await flush();
 s.listeners.ended();await flush();assert.equal(p.status().owner,'trunks');
 s.media.currentTime=32;p.setActive(false);assert.equal(s.media.paused,true);p.setActive(true);await flush();assert.equal(s.media.currentTime,32);
 p.setMix({muted:true,volume:1});assert.equal(s.media.paused,true);p.setMix({muted:false,volume:0});assert.equal(s.media.paused,true);
 p.setMix({muted:false,volume:.5});await flush();assert.equal(s.media.currentTime,32);assert.equal(p.status().gain,SOUNDTRACK_GAIN*.5);
});
test('blocked autoplay retries on gesture and failures advance with a finite fallback, then deliberate retry',async()=>{
 const s=setup(),p=s.player;s.reject(true);p.select({mode:'story',hero:'majis'});p.setActive(true);p.unlock();await flush();assert.equal(p.status().blocked,true);
 s.reject(false);p.unlock();await flush();assert.equal(p.status().playing,true);
 s.listeners.error();await flush();assert.equal(p.status().track,'bpp');s.listeners.error();await flush();assert.equal(p.status().failed,true);assert.deepEqual(p.status().errors,['7x7','bpp']);
 const loads=s.calls.filter(c=>c[0]==='load').length;p.unlock();await flush();assert.equal(s.calls.filter(c=>c[0]==='load').length,loads);
 p.retry();await flush();assert.equal(p.status().playing,true);
});
test('ducking follows strong impacts and supers, respects effects mute and schedules a smooth return',async()=>{
 const s=setup(),p=s.player;p.select({mode:'story',hero:'mdep'});p.setActive(true);p.unlock();await flush();
 assert.equal(soundtrackDuck([{t:'hit',power:'L'}]),null);assert.equal(soundtrackDuck([{t:'hit',power:'H'}]).gain,.74);
 const before=s.calls.length;p.duck([{t:'super'}],0);assert.equal(s.calls.length,before);
 p.duck([{t:'super'}]);const gains=s.calls.filter(c=>c[0]==='gain').slice(-2);assert.equal(gains[0][1],SOUNDTRACK_GAIN*.48);assert.equal(gains[1][1],SOUNDTRACK_GAIN);assert.ok(gains[1][2]>gains[0][2]);
});
test('compressed manifest contains every track once, valid levels and only Trunks has a 25s source cut',()=>{
 const m=JSON.parse(fs.readFileSync('production/music/manifest.json'));
 assert.deepEqual(m.tracks.map(t=>t.id).sort(),Object.values(CHARACTER_TRACKS).flat().sort());
 for(const t of m.tracks){assert.ok(t.duration>60);assert.ok(Math.abs(t.lufs+19)<.5);assert.ok(t.truePeakDb<=-1.5);assert.equal(t.sourceStartSeconds,t.id==='on-the-radar'?25:0);assert.ok(fs.statSync('production/music/'+t.path).size===t.bytes);}
 assert.ok(m.tracks.reduce((n,t)=>n+t.bytes,0)<25000000);
});
test('combat keys keep the duck envelope; mute remains safe when the context getter returns null',async()=>{
 let muted=false;const s=setup();
 const p=s.player;p.select({mode:'story',hero:'majis'});p.setActive(true);p.unlock();await flush();
 p.duck([{t:'super'}]);const count=s.calls.length;p.unlock();await flush();assert.equal(s.calls.length,count,'normal input preserves the scheduled duck');
 let media,available=true;
 const param={value:0,cancelScheduledValues(){},setTargetAtTime(v){this.value=v;}};
 const a={currentTime:1,destination:{},createGain:()=>({gain:param,connect(n){return n;}}),createMediaElementSource:()=>({connect(n){return n;}})};
 const q=createSoundtrackPlayer({context:()=>available?a:null,createMedia:()=>media={preload:'',src:'',addEventListener(){},getAttribute(){return this.src;},load(){},play(){return Promise.resolve();},pause(){}}});
 q.configure({'7x7':{url:'7x7'}});q.select({mode:'story',hero:'majis'});q.setActive(true);q.unlock();await flush();available=false;
 assert.doesNotThrow(()=>q.setMix({muted:true,volume:1}));assert.doesNotThrow(()=>q.setActive(false));assert.doesNotThrow(()=>q.visibilityChanged());
});

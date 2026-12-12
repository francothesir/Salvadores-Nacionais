import test from 'node:test';import assert from 'node:assert/strict';
import {createMatch,step} from '../../src/core/match.js';
import {ALL} from '../../src/data/characters/index.js';
import {HERO_ART_ACTIONS} from '../../src/data/hero-art-actions.js';
import {drawSprite,registerSprites,getDrawnAuthoredAction} from '../../src/render/sprites.js';
import {validateAuthoredTwelveTimeline} from '../../src/render/authored-twelve-timing.js';

function context(){return{draws:[],scales:[],save(){},restore(){},translate(){},rotate(){},scale(...a){this.scales.push(a);},drawImage(...a){this.draws.push(a);}};}
test('already-low recovery holds its exact approved model without replaying the attack or resetting core SF',async t=>{
 const priorImage=globalThis.Image;
 globalThis.Image=class{width=3072;height=768;naturalWidth=3072;naturalHeight=768;set src(v){if(v==='native'){this.width=this.naturalWidth=9216;}queueMicrotask(()=>this.onload());}};
 t.after(()=>{globalThis.Image=priorImage;});
 const old=HERO_ART_ACTIONS.chapuh['golpe-2M'];
 HERO_ART_ACTIONS.chapuh['golpe-2M']={right:{pack:'crouch-continuation-native',runtimeScale:.768,timeline:{sfToDrawing:Array.from({length:30},(_,i)=>Math.min(11,Math.floor(i*12/30))),endPosture:'crouch'}}};
 t.after(()=>{HERO_ART_ACTIONS.chapuh['golpe-2M']=old;});
 await registerSprites('crouch-continuation-native',{'golpe-2M':'native'},{trueAlpha:true,material:false,lazy:false,frames:12,cellSize:768,prefetch:false});
 await registerSprites('chapuh',{agachar:'legacy-low',parado:'legacy-idle'},{trueAlpha:true,material:false,lazy:false,frames:4,cellSize:768,prefetch:false});
 const f={ch:ALL.chapuh,state:'attack',sf:29,face:1,y:0,vx:0,vy:0,move:ALL.chapuh.moves['2M'],moveKey:'2M'};
 const final=context();assert.equal(drawSprite(final,f,29),true);const nativeEnd=final.draws.at(-1);
 Object.assign(f,{state:'crouch',sf:0,move:null,moveKey:null});
 for(const sf of [0,0,1,2,4,8]){f.sf=sf;const c=context();assert.equal(drawSprite(c,f,sf),true);assert.deepEqual(c.draws.at(-1),nativeEnd,'hold must keep the actual atlas cell and physical draw rectangle');assert.equal(f.sf,sf,'rendering cannot advance the core clock');assert.equal(f.state,'crouch');assert.equal(f.move,null);assert.equal(getDrawnAuthoredAction(f,'golpe-2M'),null,'a stance cannot masquerade as an attack');const held=getDrawnAuthoredAction(f,'agachar');assert.equal(held.index,11);assert.equal(held.holdingCrouch,true);}
 const st=createMatch({chars:[ALL.chapuh,ALL.trunks],training:false,seed:7});
 while(st.phase==='intro')step(st);
 st.f[0].x=1000;st.f[1].x=2000;step(st);
 step(st,{x:0,y:-1,M:1});
 for(let i=0;i<27;i++)step(st,{x:0,y:-1});
 assert.equal(st.f[0].sf,27);drawSprite(context(),st.f[0],st.frame);
 for(let i=0;i<3;i++)step(st,{x:0,y:-1});
 assert.equal(st.f[0].state,'crouch');assert.equal(st.f[0].sf,0);
 const skipped=context();drawSprite(skipped,st.f[0],st.frame);assert.equal(skipped.draws.at(-1)[1]/768,11,'skipped renders select the declared final low drawing, not the last intermediate drawing');assert.equal(skipped.draws.at(-1)[7],768*.768);
 f.face=-1;f.sf=9;const flipped=context();drawSprite(flipped,f,9);assert.equal(flipped.draws.at(-1)[1]/768,3,'crossing sides preserves the low posture');
 Object.assign(f,{state:'idle',sf:0});drawSprite(context(),f,10);
 Object.assign(f,{state:'crouch',sf:0});const fresh=context();drawSprite(fresh,f,11);assert.equal(fresh.draws.at(-1)[1]/768,0,'new crouch from standing still descends normally');
});

test('low holds use an independently approved left atlas and retain its native facing and scale',async t=>{
 const priorImage=globalThis.Image,old=HERO_ART_ACTIONS.chapuh['golpe-2M'];
 globalThis.Image=class{width=9216;height=768;naturalWidth=9216;naturalHeight=768;set src(v){this.url=v;queueMicrotask(()=>this.onload());}};
 t.after(()=>{globalThis.Image=priorImage;HERO_ART_ACTIONS.chapuh['golpe-2M']=old;});
 const timeline={sfToDrawing:Array.from({length:30},(_,i)=>Math.min(11,Math.floor(i*12/30))),endPosture:'crouch'};
 HERO_ART_ACTIONS.chapuh['golpe-2M']={right:{pack:'hold-right-native',runtimeScale:.768,timeline},left:{pack:'hold-left-native',runtimeScale:.768,timeline}};
 for(const side of ['right','left'])await registerSprites('hold-'+side+'-native',{'golpe-2M':'native-'+side},{trueAlpha:true,material:false,lazy:false,frames:12,cellSize:768,prefetch:false});
 const f={ch:ALL.chapuh,state:'attack',sf:29,face:-1,y:0,vx:0,vy:0,move:ALL.chapuh.moves['2M'],moveKey:'2M'};
 const before=context();drawSprite(before,f,29);Object.assign(f,{state:'crouch',sf:0,move:null,moveKey:null});const after=context();drawSprite(after,f,30);
 assert.equal(after.draws.at(-1)[0].url,'native-left');assert.deepEqual(after.draws,before.draws);assert.deepEqual(after.scales,before.scales);assert.equal(getDrawnAuthoredAction(f,'agachar').nativeLeft,true);
});

test('missing low hold decode keeps a complete legacy episode and cannot upgrade late',async t=>{
 const priorImage=globalThis.Image,old=HERO_ART_ACTIONS.chapuh['golpe-2M'];let delayed;
 globalThis.Image=class{width=3072;height=768;naturalWidth=3072;naturalHeight=768;set src(v){if(v.startsWith('native'))this.width=this.naturalWidth=9216;if(v==='native-delayed')delayed=()=>this.onload();else queueMicrotask(()=>this.onload());}};
 t.after(()=>{globalThis.Image=priorImage;HERO_ART_ACTIONS.chapuh['golpe-2M']=old;});
 const timeline={sfToDrawing:Array.from({length:30},(_,i)=>Math.min(11,Math.floor(i*12/30))),endPosture:'crouch'};
 HERO_ART_ACTIONS.chapuh['golpe-2M']={right:{pack:'hold-decode-native',runtimeScale:.768,timeline}};
 await registerSprites('hold-decode-native',{'golpe-2M':'native-fast'},{trueAlpha:true,material:false,lazy:false,frames:12,cellSize:768,prefetch:false});
 await registerSprites('chapuh',{agachar:'legacy-low',parado:'legacy-idle'},{trueAlpha:true,material:false,lazy:false,frames:4,cellSize:768,prefetch:false});
 const f={ch:ALL.chapuh,state:'attack',sf:29,face:1,y:0,vx:0,vy:0,move:ALL.chapuh.moves['2M'],moveKey:'2M'};drawSprite(context(),f,29);
 await registerSprites('hold-decode-native',{'golpe-2M':'native-delayed'},{trueAlpha:true,material:false,lazy:true,frames:12,cellSize:768,prefetch:false});
 Object.assign(f,{state:'crouch',sf:0,move:null,moveKey:null});let c=context();drawSprite(c,f,30);assert.equal(c.draws.at(-1)[1]/768,3);assert.equal(c.draws.at(-1)[7],768,'unavailable source keeps the entire legacy unit');
 assert.equal(typeof delayed,'function');delayed();await new Promise(resolve=>setImmediate(resolve));f.sf=1;c=context();drawSprite(c,f,31);assert.equal(c.draws.at(-1)[1]/768,3,'no late model switch during this held episode');assert.equal(getDrawnAuthoredAction(f,'agachar'),null);
 Object.assign(f,{state:'attack',sf:29,move:ALL.chapuh.moves['2M'],moveKey:'2M'});drawSprite(context(),f,60);Object.assign(f,{state:'crouch',sf:0,move:null,moveKey:null});c=context();drawSprite(c,f,61);assert.equal(c.draws.at(-1)[1]/768,11,'a following real low action may use the decoded source');
});

test('posture continuation requires a crouching move and rejects unknown markers',()=>{
 const sfToDrawing=Array.from({length:30},(_,i)=>Math.min(11,Math.floor(i*12/30)));
 assert.deepEqual(validateAuthoredTwelveTimeline({sfToDrawing,endPosture:'crouch'},ALL.chapuh.moves['2M']),[]);
 assert.ok(validateAuthoredTwelveTimeline({sfToDrawing:Array.from({length:28},(_,i)=>Math.min(11,Math.floor(i*12/28))),endPosture:'crouch'},ALL.chapuh.moves['5M']).length);
 assert.ok(validateAuthoredTwelveTimeline({sfToDrawing,endPosture:'unknown'},ALL.chapuh.moves['2M']).length);
});

test('native neutral crouch descends naturally but cannot restart after an approved low attack',async t=>{
 const priorImage=globalThis.Image,oldMove=HERO_ART_ACTIONS.chapuh['golpe-2M'],oldCrouch=HERO_ART_ACTIONS.chapuh.agachar;
 globalThis.Image=class{width=9216;height=768;naturalWidth=9216;naturalHeight=768;set src(url){this.url=url;queueMicrotask(()=>this.onload());}};
 t.after(()=>{globalThis.Image=priorImage;HERO_ART_ACTIONS.chapuh['golpe-2M']=oldMove;if(oldCrouch)HERO_ART_ACTIONS.chapuh.agachar=oldCrouch;else delete HERO_ART_ACTIONS.chapuh.agachar;});
 const stance=pack=>({pack,runtimeScale:.768,timeline:{sfToDrawing:Array.from({length:12},(_,i)=>i)}});
 HERO_ART_ACTIONS.chapuh.agachar={right:stance('neutral-crouch-right'),left:stance('neutral-crouch-left')};
 HERO_ART_ACTIONS.chapuh['golpe-2M']={right:{pack:'neutral-low-attack-right',runtimeScale:.768,timeline:{sfToDrawing:Array.from({length:30},(_,i)=>Math.min(11,Math.floor(i*12/30))),endPosture:'crouch'}}};
 for(const direction of ['right','left'])await registerSprites('neutral-crouch-'+direction,{agachar:'neutral-'+direction},{trueAlpha:true,material:false,lazy:false,frames:12,cellSize:768,prefetch:false});
 await registerSprites('neutral-low-attack-right',{'golpe-2M':'attack-right'},{trueAlpha:true,material:false,lazy:false,frames:12,cellSize:768,prefetch:false});
 const f={ch:ALL.chapuh,state:'crouch',sf:0,face:1,y:0,vx:0,vy:0,move:null,moveKey:null};
 for(let sf=0;sf<20;sf++){f.sf=sf;const c=context();drawSprite(c,f,sf);assert.equal(c.draws.at(-1)[0].url,'neutral-right');assert.equal(c.draws.at(-1)[1]/768,Math.min(sf,11));assert.equal(c.draws.at(-1)[7],768*.768);assert.equal(getDrawnAuthoredAction(f,'agachar').holdingCrouch,false);}
 Object.assign(f,{state:'attack',sf:29,move:ALL.chapuh.moves['2M'],moveKey:'2M'});const end=context();drawSprite(end,f,29);
 Object.assign(f,{state:'crouch',sf:0,move:null,moveKey:null});const low=context();drawSprite(low,f,30);assert.deepEqual(low.draws.at(-1),end.draws.at(-1),'an approved neutral descent must not override the existing low endpoint');
 Object.assign(f,{face:-1,sf:1});const flipped=context();drawSprite(flipped,f,31);assert.equal(flipped.draws.at(-1)[0].url,'neutral-left');assert.equal(flipped.draws.at(-1)[1]/768,11,'missing attack facing uses the independently approved neutral low endpoint');assert.equal(getDrawnAuthoredAction(f,'golpe-2M'),null);const drawn=getDrawnAuthoredAction(f,'agachar');assert.equal(drawn.sourceAction,'agachar');assert.equal(drawn.nativeLeft,true);assert.equal(drawn.holdingCrouch,true);assert.equal(f.move,null);assert.equal(f.sf,1);
});

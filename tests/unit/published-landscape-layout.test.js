import test from 'node:test';
import assert from 'node:assert/strict';
import { landscapeTouchLayout } from '../../src/ui/touch-layout.js';
import { fightCameraView, fighterCameraBounds, cameraPoint } from '../../src/render/fight-camera.js';
import { HEROES, BOSSES } from '../../src/data/characters/index.js';
import { createMatch, step } from '../../src/core/match.js';
import { throwPresentation } from '../../src/render/throw-presentation.js';

const overlaps = (a,b) => a.x < b.x+b.width-1e-7 && a.x+a.width > b.x+1e-7 && a.y < b.y+b.height-1e-7 && a.y+a.height > b.y+1e-7;
const inside = (r,w,h) => r.x>=0 && r.y>=0 && r.x+r.width<=w+1e-7 && r.y+r.height<=h+1e-7;
for (const [w,h] of [[844,390],[667,375],[568,320],[932,430]]) for (const leftHanded of [false,true]) for (const largeButtons of [false,true]) for (const insets of [{},{left:44,right:20,bottom:21}]) {
  test(`separate display and accessible controls ${w}x${h}, left=${leftHanded},large=${largeButtons},notch=${!!insets.left}`,()=>{
    const l=landscapeTouchLayout(w,h,{leftHanded,largeButtons,insets});
    assert.ok(l.arena.width>130); assert.ok(l.arena.height>=180);
    assert.ok(inside(l.arena,w,h)); assert.ok(inside(l.hud,w,h)); assert.ok(!overlaps(l.hud,l.arena));
    for(const [key,r] of Object.entries(l.controls)) {assert.ok(inside(r,w,h),key);assert.ok(!overlaps(r,l.arena),key+' arena');assert.ok(!overlaps(r,l.hud),key+' hud');assert.ok(r.width>=44&&r.height>=44,key+' target');}
    assert.ok(!overlaps(l.controls.dpad,l.controls.trainingPopup));
    assert.ok(!overlaps(l.controls.dpad,l.controls.lesson));
    assert.ok(!overlaps(l.controls.buttons,l.controls.question));
    assert.ok(!overlaps(l.controls.pause,l.controls.question));
    const buttons=[];for(let n=0;n<6;n++)buttons.push({x:l.controls.buttons.x+(n%3)*(l.buttonSize+l.gap),y:l.controls.buttons.y+Math.floor(n/3)*(l.buttonSize+l.gap),width:l.buttonSize,height:l.buttonSize});
    buttons.push({x:l.controls.buttons.x,y:l.controls.buttons.y+2*(l.buttonSize+l.gap),width:l.controls.buttons.width,height:44});
    for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++)assert.ok(!overlaps(buttons[i],buttons[j]));
    assert.equal(Math.sign(l.controls.dpad.x-l.controls.buttons.x),leftHanded?1:-1);
    assert.ok(Math.abs(l.logicalWidth/l.arena.width-1080/l.arena.height)<1e-12,'uniform projection');
  });
}
for(const [w,h] of [[844,390],[667,375],[568,320]])for(const largeButtons of [false,true]) {
  test(`camera keeps whole moving bodies inside the separate display ${w}x${h},large=${largeButtons}`,()=>{
    const l=landscapeTouchLayout(w,h,{largeButtons});
    for(const ch of [...HEROES,...BOSSES])for(const corner of [-1,1]) {
      const s=createMatch({chars:[ch,HEROES[0]],training:true});s.phase='fight';
      s.f[0].x=corner<0?110:2490;s.f[1].x=corner<0?1510:1090;let view;
      for(let tick=0;tick<100;tick++) {
        step(s,{y:tick===0||tick===20?1:0},{});
        const before=JSON.stringify(s);view=fightCameraView(s.f,view,1000/60,{viewportWidth:l.logicalWidth,externalHud:true});assert.equal(JSON.stringify(s),before);
        for(const f of s.f){const b=fighterCameraBounds(f);assert.ok(cameraPoint(view,f.x,b.top).y>=24-.001,ch.id+' head');assert.ok(cameraPoint(view,b.left,930).x>=-.001,ch.id+' left');assert.ok(cameraPoint(view,b.right,930).x<=l.logicalWidth+.001,ch.id+' right');}
        assert.equal(view.viewportWidth,l.logicalWidth);
      }
    }
  });
}
test('changing the display cannot change any fighter or simulation value',()=>{
  const s=createMatch({chars:[HEROES[0],BOSSES.at(-1)],training:true}),before=JSON.stringify(s);
  for(const viewportWidth of [400,800,1200,1920,2400])fightCameraView(s.f,null,1000/60,{viewportWidth,externalHud:true});
  assert.equal(JSON.stringify(s),before);
});

test('separate camera follows the paired throw through grip, arc and release at both corners',()=>{
 for(const [w,h]of[[844,390],[667,375]])for(const ch of [...HEROES,...BOSSES])for(const face of[1,-1])for(const back of[false,true]) {
  const l=landscapeTouchLayout(w,h,{largeButtons:true});
  const s=createMatch({chars:[{...ch,mech:undefined},HEROES[1]],training:true});s.phase='fight';const[a,b]=s.f;a.x=face===1?110:2490;a.face=face;b.x=a.x+face*145;
  let camera,held=false,released=false;
  for(let t=0;t<45;t++) {
   step(s,{x:back?-face:0,T:t===0?1:0},{});
   const before=JSON.stringify(s),poses=throwPresentation(s),views=s.f.map(f=>{const p=poses.get(f);return p?{...f,x:p.x,y:p.y}:f;});
   camera=fightCameraView(views,camera,1000/60,{viewportWidth:l.logicalWidth,externalHud:true});
   for(const f of views){const b=fighterCameraBounds(f);assert.ok(cameraPoint(camera,b.left,930).x>=-.001,ch.id+' grip left');assert.ok(cameraPoint(camera,b.right,930).x<=l.logicalWidth+.001,ch.id+' grip right');assert.ok(cameraPoint(camera,f.x,b.top).y>=24-.001,ch.id+' grip top');}
   held ||= a.state==='throwing';released ||= held&&a.state==='throwEnd';assert.equal(JSON.stringify(s),before);
  }
  assert.ok(held&&released,ch.id+' throw executed');
 }
});

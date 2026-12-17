import test from 'node:test';
import assert from 'node:assert/strict';
import {createPadGesture,movePadGesture,resizePadGesture} from '../../src/ui/touch-gesture.js';
const bounds={left:10,top:100,width:100,height:100};
const start={clientX:95,clientY:150,screenX:195,screenY:250};
const same=(actual,x,y)=>{assert.ok(Math.abs(actual.dx-x)<1e-9);assert.ok(Math.abs(actual.dy-y)<1e-9);};
test('layout and viewport origin changes cannot invent a vertical drag',()=>{
 const g=createPadGesture(bounds,start,true);resizePadGesture(g,true);
 same(movePadGesture(g,{clientX:97,clientY:194,screenX:197,screenY:250}),.74,0);
});
test('the first intentional drag after a same-orientation resize is not discarded',()=>{
 const g=createPadGesture(bounds,start,true);resizePadGesture(g,true);
 same(movePadGesture(g,{clientX:60,clientY:154,screenX:160,screenY:210}),0,-.8);
});
test('rotation preserves the held vector and the following physical drag remains responsive',()=>{
 const g=createPadGesture(bounds,start,true);resizePadGesture(g,false);
 same(movePadGesture(g,{clientX:600,clientY:80,screenX:700,screenY:180}),.7,0);
 same(movePadGesture(g,{clientX:600,clientY:55,screenX:700,screenY:155}),.7,-.5);
});
test('browsers without screen coordinates re-anchor safely and a new gesture starts clean',()=>{
 const g=createPadGesture(bounds,{clientX:95,clientY:150},true);resizePadGesture(g,true);
 same(movePadGesture(g,{clientX:95,clientY:400}),.7,0);
 same(movePadGesture(g,{clientX:60,clientY:360}),0,-.8);
 same(movePadGesture(createPadGesture(bounds,{clientX:60,clientY:150},true),{clientX:60,clientY:150}),0,0);
});

test('a 180-degree rotation rebases even when the viewport keeps its aspect',()=>{
 const g=createPadGesture(bounds,start,0);resizePadGesture(g,180);
 same(movePadGesture(g,{clientX:200,clientY:600,screenX:300,screenY:700}),.7,0);
});

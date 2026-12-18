import test from 'node:test';
import assert from 'node:assert/strict';
import {drawHorizontalBleed,drawSkyOverscan} from '../../src/render/stage-viewport.js';

test('reflected scenery underpaints matching edge texels on both horizontal joins',()=>{
 const calls=[],image={width:2600,height:1080},c={save(){},restore(){},translate(){},scale(){},drawImage(...a){calls.push(a);}};
 drawHorizontalBleed(c,image,100,0,2600,1080,5120);
 const edges=calls.filter(a=>a.length===9);
 assert.deepEqual(edges.map(a=>[a[1],a[5],a[7]]),[[0,98,4],[2599,2698,4]]);
 assert.ok(calls.some(a=>a.length===5),'original painting remains complete');
});
test('aerial sky overlaps the zero-Y seam before clipping its reflection',()=>{
 const rects=[],draws=[],c={save(){},restore(){},beginPath(){},rect(...a){rects.push(a);},clip(){},scale(){},translate(){},drawImage(...a){draws.push(a);}};
 drawSkyOverscan(c,{width:2600,height:1080},0,2600,1080,{top:-1395,width:4800});
 assert.deepEqual(rects[0],[0,-2,4800,4]);assert.ok(draws.length);
 rects.length=draws.length=0;drawSkyOverscan(c,{},0,2600,1080,{top:0,width:1920});assert.equal(draws.length,0);
});

test('small canvases retain two device pixels of edge coverage on each side',()=>{
 const rects=[],draws=[],scale=.2344861589;
 const c={getTransform:()=>({a:scale,b:0,c:0,d:scale}),save(){},restore(){},beginPath(){},rect(...a){rects.push(a);},clip(){},scale(){},translate(){},drawImage(...a){draws.push(a);}};
 drawSkyOverscan(c,{width:2600,height:1080},0,2600,1080,{top:-245.1463576,width:2477.758});
 assert.ok(Math.abs(rects[0][1]*scale+2)<1e-9);
 assert.ok(Math.abs(rects[0][3]*scale-4)<1e-9);
 const row=draws.find(a=>a.length===9&&a[4]===1);
 assert.ok(row,'the original edge row is repeated instead of shifting the whole painting');
 draws.length=0;
 drawHorizontalBleed(c,{width:2600,height:1080},0,0,2600,1080,4900);
 const seam=draws.find(a=>a.length===9);
 assert.ok(Math.abs(seam[7]*scale-4)<1e-9);
});

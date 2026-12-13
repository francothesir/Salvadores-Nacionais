import test from 'node:test';
import assert from 'node:assert/strict';
import {SYS} from '../../src/data/system.js';
import {expectedPairedThrowDrawing,assertPairedThrowDrawing} from '../../tools/validate-authored-attacks-browser.mjs';

test('paired QA expects a held drawing through tech, then pull/release and the independently drawn back facing',()=>{
 const f={state:'throwing',sf:6,face:1,throwDir:1},victim={state:'thrown'};
 assert.deepEqual(expectedPairedThrowDrawing('majis',f,victim),{pack:'majis-hd12',face:1,index:4,frames:12,action:'golpe-throw',size:768*.768});
 assert.equal(expectedPairedThrowDrawing('majis',{...f,sf:SYS.THROW.tech+1},victim).index,4);
 assert.equal(expectedPairedThrowDrawing('majis',{...f,sf:SYS.THROW.tech+2},victim).index,5);
 const back=expectedPairedThrowDrawing('majis',{...f,sf:SYS.THROW.hold-1,throwDir:-1},victim);
 assert.equal(back.index,8);assert.equal(back.face,-1);assert.equal(back.pack,'majis-hd12-esquerda');
 const ownBack=expectedPairedThrowDrawing('chapuh',{...f,sf:SYS.THROW.hold-1,throwDir:-1},victim);
 assert.equal(ownBack.index,6);assert.equal(ownBack.face,1);assert.equal(ownBack.pack,'chapuh-hd12');
 const recovery=expectedPairedThrowDrawing('majis',{...f,state:'throwEnd',sf:13,throwDir:-1},{state:'air_hit'});
 assert.equal(recovery.index,9);assert.equal(recovery.face,-1);
 assert.equal(expectedPairedThrowDrawing('majis',{...f,state:'idle'},victim),null);
});
test('paired QA rejects the wrong atlas, face, SF, drawing, preview, composition or native physical size',()=>{
 const row={position:[{x:1200,y:0}],camera:0,renderShake:0,
  core:{fighters:[{state:'throwing',sf:6,face:1,throwDir:1},{state:'thrown'}]},
  drawnSprite:{pack:'majis-hd12',action:'golpe-throw',face:1,sf:6,index:4,preview:false},
  geometry:[{root:{x:1200,y:930},index:4,sourceWidth:9216,sourceToken:'held-atlas',composited:true,dest:[-384*.768,-700*.768,768*.768,768*.768]}]};
 assert.equal(assertPairedThrowDrawing(row,'majis').index,4);
 for(const corrupt of[
  r=>r.drawnSprite.pack='majis-hd12-esquerda',r=>r.drawnSprite.face=-1,r=>r.drawnSprite.sf=5,
  r=>r.drawnSprite.index=5,r=>r.drawnSprite.preview=true,r=>r.geometry[0].index=5,
  r=>r.geometry[0].sourceWidth=3072,r=>r.geometry[0].composited=false,r=>r.geometry[0].dest[2]+=1,
 ]){const copy=structuredClone(row);corrupt(copy);assert.throws(()=>assertPairedThrowDrawing(copy,'majis'));}
});

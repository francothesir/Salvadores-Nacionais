import test from 'node:test';
import assert from 'node:assert/strict';
import {ALL} from '../../src/data/characters/index.js';
import {HERO_ART_ACTIONS} from '../../src/data/hero-art-actions.js';
import {spriteOptions} from '../../src/render/sprite-profiles.js';
import {registerSprites,prepareSprites,decodedSpriteNames,spriteLoadStatus,drawEffect,warmSprites} from '../../src/render/sprites.js';

const FX=['disparo','recarga','impacto','projetil','laser-carga','laser-feixe','laser-impacto'];

test('the real Dney FX profile keeps every VS effect drawable under body-cache pressure and across reselection',async t=>{
  const previous={Image:globalThis.Image,document:globalThis.document,fetch:globalThis.fetch};
  t.after(()=>Object.assign(globalThis,previous));
  const requested=[];
  globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});
  globalThis.Image=class{
    naturalWidth=48;naturalHeight=12;width=48;height=12;
    set src(url){this.url=url;if(url.startsWith('body-'))this.width=this.naturalWidth=144;requested.push(url);queueMicrotask(()=>this.onload());}
  };
  globalThis.document={createElement:()=>{
    const canvas={width:0,height:0,sourceUrl:null};
    canvas.getContext=()=>({drawImage(source){canvas.sourceUrl=source.url??source.sourceUrl;},
      getImageData:()=>({data:new Uint8ClampedArray(canvas.width*canvas.height*4)}),putImageData(){}});
    return canvas;
  }};
  const characters=Object.values(ALL),profile=spriteOptions('fx-dney',characters);
  await registerSprites('fx-dney',Object.fromEntries(FX.map(name=>[name,'effect-'+name])),profile);
  assert.equal(requested.length,0,'registration must not eagerly decode all effects');
  const assertAllDrawable=()=>{
    assert.deepEqual(decodedSpriteNames('fx-dney').sort(),[...FX].sort(),'all seven must coexist after preparation, not merely resolve seven promises');
    assert.ok(Object.values(spriteLoadStatus('fx-dney')).every(value=>value==='decoded'));
    const draws=[],context={save(){},restore(){},drawImage(source,...args){draws.push({url:source.sourceUrl,args});}};
    for(const name of FX){assert.equal(drawEffect(context,'dney',name,0,-120,-100,240,200),true,'first draw must already have '+name);assert.equal(draws.at(-1).url,'effect-'+name);}
    draws.length=0;warmSprites(context,['fx-dney']);assert.equal(draws.length,7,'the versus GPU upload pass sees all seven decoded sources');
  };
  await prepareSprites(['fx-dney'],FX);assertAllDrawable();
  const firstFXRequests=requested.filter(url=>url.startsWith('effect-')).length;assert.equal(firstFXRequests,7);
  const pack=HERO_ART_ACTIONS.dney.parado.right.pack,body=Array.from({length:8},(_,i)=>'candidate-'+i);
  await registerSprites(pack,Object.fromEntries(body.map(name=>[name,'body-'+name])),spriteOptions(pack,characters));
  await prepareSprites([pack,'fx-dney'],body);
  assert.equal(decodedSpriteNames(pack).length,4,'the independent authored body limit remains four');assertAllDrawable();
  assert.equal(requested.filter(url=>url.startsWith('effect-')).length,firstFXRequests,'body-cache pressure must not reload or evict FX');
  await registerSprites('fx-residency-other',{parado:'other-idle'},{lazy:true,trueAlpha:true,material:false,preload:[],prefetch:false,maxDecoded:1});
  await prepareSprites(['fx-residency-other']);
  assert.equal(decodedSpriteNames('fx-dney').length,0,'changing the selected fighters releases inactive Dney effects');
  await prepareSprites(['fx-dney',pack],FX);assertAllDrawable();
  assert.equal(requested.filter(url=>url.startsWith('effect-')).length,14,'reselection decodes each released effect once');
  await prepareSprites(['fx-dney',pack],FX);assertAllDrawable();
  assert.equal(requested.filter(url=>url.startsWith('effect-')).length,14,'repeated readiness does not mask eviction by silently loading again');
});

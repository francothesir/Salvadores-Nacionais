import test from 'node:test';
import assert from 'node:assert/strict';
import {installGeometryCapture,actorBodyDraws} from '../../tools/validate-authored-attacks-browser.mjs';

// Exercise the actual closure serialized into both browser validators. These
// are canvas-command fixtures, not a claim of browser/gameplay coverage.
function capture(t,{backing=1,zoom=1,offsetY=0,shake=0,sx=0,sy=0,face=1,layer=false,displaced=0,bodyScale=1,viewportWidth=1920}={}){
 const saved={window:globalThis.window,document:globalThis.document,OffscreenCanvas:globalThis.OffscreenCanvas};
 t.after(()=>{for(const [k,v]of Object.entries(saved))if(v===undefined)delete globalThis[k];else globalThis[k]=v;});
 class Context{
  constructor(canvas){this.canvas=canvas;this.matrix=[1,0,0,1,0,0];this.globalAlpha=1;}
  getTransform(){const [a,b,c,d,e,f]=this.matrix;return{a,b,c,d,e,f};}
  drawImage(){}
 }
 const canvas={width:viewportWidth*backing,height:1080*backing},game=new Context(canvas);canvas.getContext=()=>game;
 const fighter=x=>({x,y:0,state:'attack',sf:4,face,buf:{cur:{}},res:{},ch:{id:'majis'}});
 const app={cam:680,camera:{zoom,offsetY,viewportWidth},frame:4,fx:{shake,parts:[]},st:{f:[fighter(1200),fighter(2200)],events:[],ents:[]}};
 globalThis.window={__app:app,__snDraws:[],__snLayers:new Set()};
 globalThis.document={getElementById:()=>canvas};globalThis.OffscreenCanvas=undefined;
 installGeometryCapture({widths:[768]});
 const rootX=520+displaced,rootY=930;
 if(layer){
  const off={width:1024,height:1024},ctx=new Context(off);
  ctx.matrix=[face*bodyScale,0,0,bodyScale,100,200];
  ctx.drawImage({width:9216,height:768},4*768,0,768,768,-384,-700,768,768);
  game.matrix=[backing*zoom,0,0,backing*zoom,backing*(sx+zoom*(rootX-100)),backing*(offsetY+sy+zoom*(rootY-200))];
  game.drawImage(off,0,0);
 }else{
  game.matrix=[backing*zoom*face*bodyScale,0,0,backing*zoom*bodyScale,backing*(sx+zoom*rootX),backing*(offsetY+sy+zoom*rootY)];
  game.drawImage({width:9216,height:768},4*768,0,768,768,-384,-700,768,768);
 }
 return window.__snCapture();
}

for(const layer of[false,true])test(`QA restores physical roots and native scale after mobile backing, zoom and shake (${layer?'composited':'direct'})`,t=>{
 const row=capture(t,{backing:.4,zoom:.6,offsetY:372,shake:22,sx:17,sy:-13,face:-1,layer});
 assert.equal(row.geometry.length,1);const draw=row.geometry[0];
 assert.ok(draw.composited);assert.equal(draw.index,4);assert.equal(draw.sourceWidth,9216);
 assert.ok(Math.abs(draw.root.x-(520+17/.6))<1e-8);assert.ok(Math.abs(draw.root.y-(930-13/.6))<1e-8);
 assert.ok(Math.abs(draw.matrixWorld[0]+1)<1e-8);assert.ok(Math.abs(draw.matrixWorld[3]-1)<1e-8);
 assert.equal(row.renderShake,22/.6);assert.equal(actorBodyDraws(row).length,1);
 assert.deepEqual(draw.dest,[-384,-700,768,768]);
});
test('camera normalization does not accept a displaced fighter or erase an incorrect body scale',t=>{
 const row=capture(t,{backing:.5,zoom:.55,offsetY:418.5,displaced:90,bodyScale:1.2});
 assert.equal(actorBodyDraws(row).length,0);
 assert.ok(Math.abs(row.geometry[0].matrixWorld[0]-1.2)<1e-8);
});
test('unzoomed desktop capture retains its original physical coordinate contract',t=>{
 const row=capture(t);assert.equal(actorBodyDraws(row).length,1);
 assert.deepEqual(row.geometry[0].matrixWorld,[1,0,0,1,520,930]);
});
for(const layer of[false,true])test(`separate landscape arena retains physical roots with a non16:9 viewport (${layer?'composited':'direct'})`,t=>{
 const row=capture(t,{viewportWidth:1366.43,backing:.4,zoom:.68,offsetY:297.6,face:-1,layer});
 assert.equal(actorBodyDraws(row).length,1);
 assert.ok(Math.abs(row.geometry[0].root.x-520)<1e-8);
 assert.ok(Math.abs(row.geometry[0].root.y-930)<1e-8);
 assert.ok(Math.abs(row.geometry[0].matrixWorld[0]+1)<1e-8);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const executablePath=process.env.CHROMIUM_PATH||['/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const moduleURL=async file=>'data:text/javascript;base64,'+Buffer.from(await fs.readFile(new URL(file,import.meta.url),'utf8')).toString('base64');
// A negative control must retain the historical bug even when shared helpers improve.
const urls={fixed:await moduleURL('../../src/render/belem-sky.js'),legacy:await moduleURL('../fixtures/stage-viewport-before-20261217.js'),current:await moduleURL('../../src/render/stage-viewport.js')};

test('Belém sky stays exact on CPU/default and rejects legacy seams with software GPU AA',async t=>{
 assert.ok(executablePath,'Set CHROMIUM_PATH to execute the real Canvas raster regression');
 // Axis-aligned CPU Canvas may snap both edges without AA and therefore does
 // not expose the old coverage gap. Exercise it as a positive too, while a
 // measured SwiftShader GPU path reproduces AA without requiring a real GPU.
 for(const backend of [
  {name:'default',args:[]},
  {name:'swiftshader',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-gpu-rasterization','--ignore-gpu-blocklist']}
 ]){
 const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...backend.args]});
 try{
  const cdp=await browser.newBrowserCDPSession(),{gpu}=await cdp.send('SystemInfo.getInfo');
  if(backend.name==='swiftshader'){
   assert.ok(gpu.devices.some(device=>/SwiftShader/i.test(device.deviceString||'')),'negative control uses the requested software GPU');
   for(const key of ['2d_canvas','gpu_compositing','rasterization'])assert.match(gpu.featureStatus[key]||'',/^enabled/,key+' must be enabled for the real AA control');
  }
  const page=await browser.newPage();
  for(const readFrequently of [false,true]){
  const result=await page.evaluate(async({urls,readFrequently})=>{
   const {drawBelemSkyOverscan}=await import(urls.fixed),{drawSkyOverscan,drawHorizontalBleed:drawLegacyHorizontalBleed}=await import(urls.legacy),{drawHorizontalBleed}=await import(urls.current);
   const image=new OffscreenCanvas(1920,1080),ic=image.getContext('2d');ic.fillStyle='rgb(108,82,127)';ic.fillRect(0,0,1920,1080);
   function render(zoom,sx,sy,fixed){
    const canvas=new OffscreenCanvas(1920,1080),c=canvas.getContext('2d',{willReadFrequently:readFrequently}),offsetY=930*(1-zoom),width=Math.ceil(1920/zoom+256),top=-offsetY/zoom-128;
    c.fillStyle='#14101e';c.fillRect(0,0,1920,1080);
    const background=new OffscreenCanvas(width,1080),bg=background.getContext('2d');(fixed?drawHorizontalBleed:drawLegacyHorizontalBleed)(bg,image,0,0,1920,1080,width);
    c.translate(sx,sy+offsetY);c.scale(zoom,zoom);c.translate(-128,0);
    if(fixed)drawBelemSkyOverscan(c,image,1920,1080,{top,width});else drawSkyOverscan(c,image,0,1920,1080,{top,width});
    c.drawImage(background,0,0);
    const data=c.getImageData(0,0,1920,1080).data;
    const y0=sy+offsetY,joins=Array.from({length:Math.ceil(width/1920)-1},(_,n)=>sx+((n+1)*1920-128)*zoom);
    let horizontalError=0,verticalError=0;
    const pixelError=(x,y)=>{const at=(y*1920+x)*4;return Math.max(Math.abs(data[at]-108),Math.abs(data[at+1]-82),Math.abs(data[at+2]-127),255-data[at+3]);};
    if(y0>=3)for(let y=Math.floor(y0)-2;y<=Math.ceil(y0)+2;y++)for(let x=10;x<1910;x++)horizontalError=Math.max(horizontalError,pixelError(x,y));
    for(const join of joins)if(join>3&&join<1917)for(let x=Math.floor(join)-2;x<=Math.ceil(join)+2;x++)for(let y=10;y<Math.max(10,Math.floor(y0)-4);y++)verticalError=Math.max(verticalError,pixelError(x,y));
    return {zoom,sx,sy,horizontalError,verticalError,joins,y0,willReadFrequently:c.getContextAttributes().willReadFrequently};
   }
   const legacy=render(.6652996471870651,0,0,false),cases=[];
   for(const zoom of [.4,.5003,.6652996471870651,.8317,1])for(const [sx,sy]of [[0,0],[-3.25,2.625],[3.375,-2.125]])cases.push(render(zoom,sx,sy,true));
   return {legacy,cases};
  },{urls,readFrequently});
  t.diagnostic(JSON.stringify({browser:browser.version(),backend:backend.name,willReadFrequently:readFrequently,featureStatus:gpu.featureStatus,devices:gpu.devices,legacy:result.legacy,fixedCases:result.cases.length}));
  if(backend.name==='swiftshader'&&!readFrequently){
   // Same published apex camera; these unchanged limits must fail the legacy
   // implementation on the real GPU rasterizer, never a hand-injected line.
   assert.ok(result.legacy.horizontalError>=10,'GPU AA must expose the former world-y0 dark seam');
   assert.ok(result.legacy.verticalError>=5,'GPU AA must expose the former reflected side seam');
  }
  for(const row of result.cases){assert.equal(row.willReadFrequently,readFrequently);assert.equal(row.horizontalError,0,JSON.stringify(row));assert.equal(row.verticalError,0,JSON.stringify(row));}
  }
 }finally{await browser.close();}
 }
});

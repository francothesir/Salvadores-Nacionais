import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
const executablePath=process.env.CHROMIUM_PATH||['/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const data=async file=>'data:text/javascript;base64,'+Buffer.from(await fs.readFile(new URL(file,import.meta.url),'utf8')).toString('base64');
const urls={fixed:await data('../../src/render/stage-viewport.js'),old:await data('../fixtures/stage-viewport-before-device-padding-20261217.js')};

test('painted sky joins remain opaque at the real small Rio projection and lower render scales',async t=>{
 assert.ok(executablePath,'Set CHROMIUM_PATH for the Canvas raster regression');
 for(const backend of [{name:'default',args:[]},{name:'swiftshader',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-gpu-rasterization','--ignore-gpu-blocklist']}]){
  const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...backend.args]});
  try{
   const cdp=await browser.newBrowserCDPSession(),{gpu}=await cdp.send('SystemInfo.getInfo');
   if(backend.name==='swiftshader'){
    assert.ok(gpu.devices.some(d=>/SwiftShader/i.test(d.deviceString||'')));
    assert.match(gpu.featureStatus['2d_canvas']||'',/^enabled/);
   }
   const page=await browser.newPage();
   for(const readFrequently of [false,true]){
    const result=await page.evaluate(async({urls,readFrequently})=>{
     const fixed=await import(urls.fixed),old=await import(urls.old);
     const paintings=[[1920,1080],[2600,1080],[2600,826]].map(([w,h])=>{const image=new OffscreenCanvas(w,h),ic=image.getContext('2d');ic.fillStyle='rgb(20,120,239)';ic.fillRect(0,0,w,h);return image;});
     function render(w,h,zoom,sx,sy,x,renderer,image=paintings[1]){
      const canvas=new OffscreenCanvas(w,h),c=canvas.getContext('2d',{willReadFrequently:readFrequently}),unit=h/1080,scale=unit*zoom,offset=930*(1-zoom),view={width:w/scale+128,top:-offset/zoom};
      // Keep the outer viewport clip beyond the sampled canvas during subpixel shake;
      // its antialiased edge is not a reflected-image join.
      c.fillStyle='#14101e';c.fillRect(0,0,w,h);c.setTransform(unit,0,0,unit,sx,sy+offset*unit);c.scale(zoom,zoom);
      renderer.drawHorizontalBleed(c,image,x,0,image.width,image.height,view.width);renderer.drawSkyOverscan(c,image,x,image.width,image.height,view);
      const pixels=c.getImageData(0,0,w,h).data,y0=sy+offset*unit,error=(px,py)=>{const i=(py*w+px)*4;return Math.max(Math.abs(pixels[i]-20),Math.abs(pixels[i+1]-120),Math.abs(pixels[i+2]-239),255-pixels[i+3]);};
      let horizontalError=0,verticalError=0,verticalAt=null;
      for(let y=Math.max(1,Math.floor(y0)-2);y<=Math.min(h-2,Math.ceil(y0)+2);y++)for(let px=10;px<w-10;px++)horizontalError=Math.max(horizontalError,error(px,y));
      const joins=[];for(let edge=x;edge>0;edge-=image.width)joins.push(edge);for(let edge=x+image.width;edge<view.width;edge+=image.width)joins.push(edge);
      for(const edge of joins){const at=sx+edge*scale;if(at>3&&at<w-4)for(let px=Math.floor(at)-2;px<=Math.ceil(at)+2;px++)for(let y=10;y<Math.floor(y0)-4;y++){const e=error(px,y);if(e>verticalError){verticalError=e;verticalAt={px,y,clipRight:sx+view.width*scale,join:at};}}}
      return{w,h,painting:[image.width,image.height],zoom,sx,sy,x,scale,y0,clipRight:sx+view.width*scale,horizontalError,verticalError,verticalAt};
     }
     const legacy=render(581,320,.7913907863244876,0,0,0,old),cases=[];
     for(const image of paintings)for(const [w,h,z,sx,sy]of [[581,320,.7913907863244876,0,0],[581,320,.7913907863244876,-3.25,2.625],[384,216,.4,.375,-.625],[768,432,.7913907863244876,0,0],[1920,1080,.6652996471870651,0,0],[844,390,.5003,3.375,-2.125]])for(const x of [0,-137.25,103.375])cases.push(render(w,h,z,sx,sy,x,fixed,image));
     const controls=[];for(const [w,h,z]of [[581,320,.7913907863244876],[384,216,.4],[581,320,.4],[844,390,.5003]])for(const sy of [0,.125,.375,.625,.875])controls.push(render(w,h,z,0,sy,0,old));
     return{legacy,cases,oldWorst:Math.max(...controls.map(r=>Math.max(r.horizontalError,r.verticalError)))};
    },{urls,readFrequently});
    t.diagnostic(JSON.stringify({browser:browser.version(),backend:backend.name,willReadFrequently:readFrequently,legacy:result.legacy,oldWorst:result.oldWorst,fixedWorst:Math.max(...result.cases.map(r=>Math.max(r.horizontalError,r.verticalError))),cases:result.cases.length}));
    if(backend.name==='swiftshader'&&!readFrequently)assert.ok(result.oldWorst>0,'frozen published renderer must expose its real subpixel dark join');
    for(const row of result.cases){assert.ok(row.clipRight>row.w+4,JSON.stringify(row));assert.equal(row.horizontalError,0,JSON.stringify(row));assert.equal(row.verticalError,0,JSON.stringify(row));}
   }
  }finally{await browser.close();}
 }
});

import { stageViewport, drawHorizontalBleed, drawSkyOverscan, drawFloorOverscan } from './stage-viewport.js';
import { drawBelemSkyOverscan } from './belem-sky.js';
import {BELEM_LAYERS,BELEM_OBJECTS,BELEM_BANDS,stageFrame} from '../data/belem-stage.js';
import {prepareStageObjects,drawPrepared,canPrepare,loadPersistentImage} from './stage-packs.js';
const state={pack:null,images:new Map(),errors:[],ready:false,fast:null};
const cache={background:null,backgroundCam:null,ground:null,groundCam:null};
const canvas=(w,h)=>typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h});
function surface(name,width,height){
 const old=cache[name];if(old&&old.width>=width&&old.height>=height)return old;
 const w=Math.min(5120,Math.ceil(Math.max(width,(old?.width||0)*1.5)/256)*256);
 const h=name==='background'?1080:Math.min(768,Math.ceil(Math.max(height,(old?.height||0)*1.5)/128)*128);
 cache[name]=canvas(w,h);cache[name+'Cam']=null;return cache[name];
}
export function belemStageStatus(){return{ready:state.ready,loaded:state.images.size,errors:[...state.errors],groups:state.pack?.groups??0,prepared:!!state.fast};}
let loading=null,pendingLoading=null,registeredPack=null;
/** Register the first arena without fetching or decoding its art. */
export function registerBelemStage(pack){registeredPack=pack;}
function trackLoading(promise,pack=null){
 const request={promise,pack};loading=promise;pendingLoading=request;
 const settled=()=>{if(pendingLoading===request)pendingLoading=null;};
 Promise.resolve(promise).then(settled,settled);return promise;
}
/** Promessa do carregamento atual de Belém (resolvida se não houver). */
export function belemStageLoading(){return loading||Promise.resolve();}
/** Registra um carregamento que ainda vai começar (depois da interface essencial). */
export function expectBelemStage(promise){trackLoading(promise);}
export function loadBelemStage(pack){
 registeredPack=pack;
 if(pendingLoading?.pack===pack)return pendingLoading.promise;
 return trackLoading(loadBelem(pack),pack);
}
/** Retry an incomplete arena after its previous request has settled. */
export function requestBelemStage({retry=false}={}){
 if(pendingLoading)return pendingLoading.promise;
 const pack=registeredPack||state.pack;
 if(pack&&(!state.ready||retry||state.pack!==pack))return loadBelemStage(pack);
 return belemStageLoading();
}
const requiredLayers = ['ceu','horizonte','agua','arquitetura','feira','calcamento'];
async function loadBelem(pack){
 state.pack=pack;state.images.clear();state.errors=[];state.ready=false;state.fast=null;
 cache.backgroundCam=cache.groundCam=null;
 await Promise.all(Object.entries(pack.assets).filter(([,a])=>a.kind!=='audio').map(async([id,a])=>{
  try{
   const priority=requiredLayers.includes(id)?'essential':'background';
   const img=await loadPersistentImage(a.url,undefined,{priority});
   if(state.pack===pack)state.images.set(id,img);
  }
  catch{state.errors.push(id);}
 }));
 const complete=requiredLayers.every(id=>state.images.has(id));
 // Pré-monta os objetos (mesma ordem de desenho) para a luta não redesenhar 31 objetos por quadro.
 if(complete&&canPrepare()){
  try{
   const assets=Object.fromEntries(Object.entries(pack.assets).map(([k,a])=>[k,a.frames===6?{...a,cellWidth:a.cellWidth??500,crop:a.crop??[0,0,500,500]}:a]));
   const list=bands=>bands.flatMap(b=>BELEM_OBJECTS.filter(o=>o.band===b)).map(o=>({...o,fps:o.fps??4}));
   const back=await prepareStageObjects(list(['water','boats']),assets,state.images);
   const front=await prepareStageObjects(list(BELEM_BANDS.slice(2)),assets,state.images);
   if(state.pack===pack)state.fast={back,front};
  }catch{state.fast=null;}
 }
 // Só fica pronto depois de pré-montado: a luta nunca desenha o caminho lento no meio.
 if(state.pack===pack)state.ready=complete;
 return belemStageStatus();
}
function image(id){return state.images.get(id);}
function layer(c,id,cam,factor,viewportWidth=1920){const img=image(id);if(!img)return;const top=id==='feira'?747:id==='primeiro-plano'?980:0,height=id==='feira'?79:id==='primeiro-plano'?100:1080;
 const x=-Math.round(cam*factor);c.save();c.beginPath();c.rect(0,top,viewportWidth,height);c.clip();
 // Cropped panorama bands preserve their original pixel scale and horizon.
 drawHorizontalBleed(c,img,x,0,img.width,1080,viewportWidth);
 c.restore();}
function object(c,o,cam,frame,viewportWidth=1920){
 const img=image(o.asset),a=state.pack.assets[o.asset];if(!img||!a)return;
 const [sx,sy,sw,sh]=a.crop??[0,0,a.frames===6?500:img.width,a.frames===6?500:img.height];
 const w=o.w??o.h*sw/sh,h=o.h??o.w*sh/sw,x=o.x-cam*o.factor-w/2,y=o.y-h;
 if(x+w<0||x>viewportWidth)return;
 c.save();c.globalAlpha=o.opacity??1;
 c.drawImage(img,sx+(a.frames===6?stageFrame(frame,o.fps,o.phase)*500:0),sy,sw,sh,x,y,w,h);c.restore();
}
export function drawBelemGround(c,texture,cam,viewportWidth=1920,bottom=1080){
 const top=826;
 // Each scanline samples the same tiled plane in world coordinates.
 for(let y=top;y<bottom;y+=2){const q=(y-top)/(1080-top),scale=1+(y-930)/260,tile=1024*scale;
  const row=Math.floor(1024*(1-1/(1+q*2)))%1024;
  const offset=((cam*scale+(viewportWidth/2)*(scale-1))%tile+tile)%tile;
  for(let x=-offset;x<viewportWidth;x+=tile)c.drawImage(texture,0,row,1024,2,x,y,tile,2);
 }
 const shade=c.createLinearGradient(0,top,0,1080);shade.addColorStop(0,'rgba(27,17,43,.25)');shade.addColorStop(1,'rgba(27,17,43,.12)');c.fillStyle=shade;c.fillRect(0,top,viewportWidth,bottom-top);
 c.fillStyle='#353139';c.fillRect(0,top-2,viewportWidth,3);
}
// Use the full-size composite only after the layer request has failed.
// The small menu poster cannot cover a 1920×1080 fight at native resolution.
export function belemFallbackReady() {
 const scene=image('carregamento');
 return !pendingLoading && !state.ready && scene?.width===1920 && scene.height===1080;
}
export function drawBelemFallback(c,viewport) {
 if(!belemFallbackReady())return false;
 const scene=image('carregamento'),view=stageViewport(viewport),x=(view.width-scene.width)/2;
 drawSkyOverscan(c,scene,x,scene.width,scene.height,view);
 drawFloorOverscan(c,scene,x,0,scene.width,scene.height,view);
 return true;
}
export function drawBelemStage(c,cam,frame=0,warm=false,options={}){
 const view=stageViewport(options);const vw=Math.ceil(view.width);
 if(!state.ready)return false;
 const safeCam=options.viewport?cam:Math.max(0,Math.min(680,cam));
 const pixelCam=Math.round(safeCam);
 // Cache only pixels that will be sampled. Oversized mutable canvases forced
 // full multi-megapixel surface uploads during camera movement.
 surface('background',vw,1080);
 if(cache.backgroundCam!==pixelCam||cache.width!==vw){const bg=cache.background.getContext('2d');bg.clearRect(0,0,vw,1080);for(const L of BELEM_LAYERS.slice(0,5))layer(bg,L.id,pixelCam,L.factor,vw);cache.backgroundCam=pixelCam;cache.width=vw;}
 if(view.top<0)drawBelemSkyOverscan(c,image('ceu'),image('ceu').width,1080,view);
 c.drawImage(cache.background,0,0,vw,1080,0,0,vw,1080);
 if(state.fast){drawPrepared(c,state.fast.back,safeCam,frame,false,warm,vw);layer(c,'feira',safeCam,.78,vw);drawPrepared(c,state.fast.front,safeCam,frame,false,warm,vw);}
 else{
 for(const band of['water','boats'])for(const o of BELEM_OBJECTS)if(o.band===band)object(c,o,safeCam,frame,vw);
 layer(c,'feira',safeCam,.78,vw);
 for(const band of BELEM_BANDS.slice(2))for(const o of BELEM_OBJECTS)if(o.band===band)object(c,o,safeCam,frame,vw);
 }
 const groundHeight=Math.ceil(view.bottom-826);
 surface('ground',vw,groundHeight);
 if(cache.groundCam!==pixelCam||cache.groundWidth!==vw||cache.groundBottom!==view.bottom){const floor=cache.ground.getContext('2d');floor.setTransform(1,0,0,1,0,-826);drawBelemGround(floor,image('calcamento'),pixelCam,vw,view.bottom);cache.groundCam=pixelCam;cache.groundWidth=vw;cache.groundBottom=view.bottom;}
 c.drawImage(cache.ground,0,0,vw,view.bottom-826,0,826,vw,view.bottom-826);
 layer(c,'primeiro-plano',safeCam,1.05,vw);
 return true;
}
/** Decodifica e prepara as camadas antes da luta (tela de versus), fora de um quadro de jogo. */
export function warmBelemStage(cam){if(!state.ready)return false;const cv=canvas(1920,1080);return drawBelemStage(cv.getContext('2d'),cam,0);}
export function drawBelemPresentation(c,id,x,y,w,h){const img=image(id);if(!img)return false;c.drawImage(img,x,y,w,h);return true;}

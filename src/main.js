import { spritePresentationStatus } from './render/sprites.js';
import { createApp } from './ui/app.js';
import { createDevices } from './ui/devices.js';
import { registerSprites, spriteLoadStatus, spriteLoadingDiagnostics } from './render/sprites.js';
import { loadStagePosters, stagePosterStatus } from './render/stage-posters.js';
import { loadBelemStage, belemStageStatus, expectBelemStage } from './render/belem-stage.js';
import { configureStageAudio, stageAudioStatus, sfx, configureSoundtrack, soundtrackStatus } from './ui/audio.js';
import { configureFighterAudio, fighterAudioStatus } from './ui/fighter-audio-player.js';
import { CLIPS } from './ui/fighter-audio-library.js';
import { createTouch } from './ui/touch.js';
import { landscapeTouchLayout, touchSafeInsets } from './ui/touch-layout.js';
import { createPlayOptions } from './ui/play-options.js';
import {HEROES, BOSSES} from './data/characters/index.js';
import {spriteOptions} from './render/sprite-profiles.js';
import {registerStageArt,stageArtStatus} from './render/stage-packs.js';
import {configureFighterMaterial,fighterMaterialStatus} from './render/fighter-material.js';
import {loadComicUi,comicUiStatus,comicUiLoaded} from './render/comic-ui.js';
import {prewarmPixelArt} from './render/retro-ui.js';
import {spriteWorkerStatus} from './render/sprite-worker.js';
import {assetLoadStatus} from './render/asset-loading.js';
import {persistentImageStatus} from './render/persistent-image.js';

configureFighterAudio(CLIPS);
configureSoundtrack(window.__SOUNDTRACK || {});
const canvas = document.getElementById('game');
const devices = createDevices(window);
const q = new URLSearchParams(location.search);
configureFighterMaterial(q.get('material')!=='off');
window.__fighterMaterialStatus=fighterMaterialStatus;
const touch = createTouch(devices);
if (q.has('touch')) touch.show();
const app = createApp(canvas, devices, { boxes: q.has('boxes'), autoplay: q.has('auto'),
  requireSprites: q.get('sprites') !== 'off' && Object.keys(window.__SPRITES || {}).length > 0,
  requireStageArt: Object.keys(window.__STAGEPOSTERS || {}).length > 0 });

let fitKey = '';
function fit() {
  app.touchUI = document.documentElement.classList.contains('touch');
  const portrait = app.touchUI && innerHeight > innerWidth && app.screen === 'fight';
  const landscape = app.touchUI && innerWidth >= innerHeight && app.screen === 'fight';
  const insets = app.touchUI ? touchSafeInsets() : {};
  const key = `${innerWidth}|${innerHeight}|${portrait}|${landscape}|${app.screen}|${app.touchUI}|${app.renderScale || 1}|${devicePixelRatio || 1}|${app.preferences.leftHanded}|${app.preferences.largeButtons}|${JSON.stringify(insets)}`;
  if (key === fitKey) return; fitKey = key;
  app.mobilePortrait = portrait;
  app.touchLandscape = landscape;
  app.touchLandscapeLayout = landscape ? landscapeTouchLayout(innerWidth,innerHeight,
    {leftHanded:app.preferences.leftHanded,largeButtons:app.preferences.largeButtons,insets}) : null;
  if (landscape) {
    const arena=app.touchLandscapeLayout.arena;
    const density=Math.min(devicePixelRatio||1,2)*(app.renderScale||1);
    const height=Math.max(320,Math.min(1080,Math.round(arena.height*density/8)*8));
    const width=Math.max(1,Math.ceil(height*arena.width/arena.height));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;
      const c=canvas.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';}
    app.fightViewportWidth=canvas.width/canvas.height*1080;
    canvas.style.position='fixed';canvas.style.left=`${arena.x}px`;canvas.style.top=`${arena.y}px`;canvas.style.transform='none';
    canvas.style.width=`${arena.width}px`;canvas.style.height=`${arena.width*canvas.height/canvas.width}px`;
    document.documentElement.style.setProperty('--arena-height',canvas.style.height);
    return;
  }
  app.fightViewportWidth=1920;
  canvas.style.position='';canvas.style.left='';canvas.style.top='';canvas.style.transform='';
  const r = Math.min(innerWidth / 1920, (portrait ? Math.max(120, innerHeight - 360) : innerHeight) / 1080);
  document.documentElement.style.setProperty('--arena-height', `${Math.floor(1080*r)}px`);
  // Match the backing store to the displayed arena; simulation stays at 1920×1080 / 60Hz.
  const nativeWidth = Math.min(1280, Math.max(768, Math.round(1920*r*Math.min(devicePixelRatio || 1,2)/16)*16));
  const backingWidth = app.touchUI ? Math.max(640,Math.round(nativeWidth*(app.renderScale || 1)/16)*16) : 1920;
  if(canvas.width!==backingWidth||canvas.height!==backingWidth*9/16){canvas.width=backingWidth;canvas.height=backingWidth*9/16;
    const c=canvas.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';}
  canvas.style.width = `${Math.floor(1920 * r)}px`;
  canvas.style.height = `${Math.floor(1080 * r)}px`;
}
addEventListener('resize', fit);
addEventListener('touchstart', () => setTimeout(fit, 50), { once: true, passive: true });
fit();
touch.bind(app);
const playOptions = createPlayOptions(app, touch);
app.onRender = () => { fit(); touch.sync(); playOptions.sync(); };
window.__spritePresentationStatus = spritePresentationStatus;
window.__cameraStatus = () => app.camera;
window.__app = app; // acesso para testes automáticos
window.__roster = { HEROES, BOSSES };
// Retratos pixelados prontos antes da escolha de personagens (sem travar a tela de versus).
window.__comicUiStatus=comicUiStatus;
window.__spriteWorkerStatus=spriteWorkerStatus;
window.__assetLoadStatus=assetLoadStatus;
window.__persistentImageStatus=persistentImageStatus;
const stagePostersReady = loadStagePosters(window.__STAGEPOSTERS || {});
window.__stagePosterStatus = stagePosterStatus;
const uiReady=window.__COMIC_UI?loadComicUi(window.__COMIC_UI):Promise.resolve();
if(window.__COMIC_UI)void comicUiLoaded().then(()=>prewarmPixelArt([...HEROES,...BOSSES].map(ch=>ch.id))).catch(()=>{});

// Sprites embutidos pelo empacotador (production/sprites/final). ?sprites=off força o manequim.
window.__spriteLoadStatus = spriteLoadStatus;
window.__spriteLoadingDiagnostics = spriteLoadingDiagnostics;
const packs = q.get('sprites') === 'off' ? {} : window.__SPRITES || {};
const belemPack = (window.__STAGEPACKS || {}).belem;
window.__stageStatus = belemStageStatus;
window.__stageArtStatus = stageArtStatus;
window.__stageAudioStatus = stageAudioStatus;
if (q.has('audioLab')) { window.__fighterAudioStatus = fighterAudioStatus; window.__soundtrackStatus = soundtrackStatus; }
// Cenários só começam a baixar depois do essencial do título, para não atrasar a abertura.
if (belemPack && q.get('stage') !== 'off') {
  expectBelemStage(uiReady.then(() => loadBelemStage(belemPack)));
  // Each arena selects its own registered audio pack.
}
for (const [id, pack] of Object.entries(window.__STAGEPACKS || {})) configureStageAudio(pack, id);
// Arenas pintadas só registram metadados; cada uma baixa quando aparece.
registerStageArt(window.__STAGEPACKS || {});
const soundButton=document.getElementById('sound');
soundButton?.addEventListener('click',()=>{const muted=sfx.toggleMute();soundButton.textContent=muted?'SOM: DESLIGADO':'SOM: LIGADO';soundButton.setAttribute('aria-pressed',String(muted));});
window.__startupStatus={phase:'loading',errors:[]};
Promise.all(Object.entries(packs).map(([id, sheets]) => {
  return registerSprites(id, sheets, { ...spriteOptions(id, [...HEROES, ...BOSSES]), posters: (window.__SPRITEPOSTERS || {})[id] });
})).then(()=>Promise.all([uiReady, stagePostersReady])).then(() => {
  window.__startupStatus={phase:'ready',errors:[]};
  document.getElementById('loading')?.remove();
  const labHero = q.get('audioLab');
  if (HEROES.some(ch => ch.id === labHero)) {
    const rival = labHero === 'majis' ? 'belga' : 'majis';
    app.mode = 'training';
    app.hero = HEROES.findIndex(ch => ch.id === labHero);
    app.foe = HEROES.find(ch => ch.id === rival);
    app.stageId = 'belem';
    app.enterVs();
  }
  app.run();
}).catch(error=>{
  window.__startupStatus={phase:'failed',errors:[String(error?.message||error)]};
  const loading=document.getElementById('loading');
  if(loading){
    loading.textContent='Não foi possível abrir o jogo. ';
    const retry=document.createElement('button');retry.textContent='Tentar novamente';
    retry.style.minHeight='44px';retry.style.padding='8px 18px';
    retry.addEventListener('click',()=>location.reload());loading.append(retry);
  }
});

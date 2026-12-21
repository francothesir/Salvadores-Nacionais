import { evadeView, retreatOffset } from './stride-timing.js';
import { pushedWalkView } from './locomotion-clock.js';
import { spriteAttachmentPoint } from './sprite-attachments.js';
import { HERO_ART_ACTIONS } from '../data/hero-art-actions.js';
import { FIGHTER_EXCLUSIVE_ART } from '../data/fighter-exclusive-art.js';
import { authoredActionPacks, authoredActionView, authoredCrouchHoldView, createAuthoredActionSelector } from './authored-actions.js';
import { ALTERNATE_PALETTES } from '../data/alternate-palettes.js';
import { animFor, CELL, FOOT } from './anim.js';
import { characterSpriteBases } from './sprite-pack-ids.js';
import { spriteProgress } from './sprite-timing.js';
import { paiAnimation } from './pai-fujao-timing.js';
import { applyFighterMaterial, materialStrength, noteMaterialOffThread } from './fighter-material.js';
import { keyOutPixels, recolorPixels } from './sprite-pixels.js';
import { decodeStripOffThread, decodeAltStripOffThread, spriteWorkerAvailable, resetSpriteWorker, promoteSpriteDecode } from './sprite-worker.js';

import { fetchAssetBytes, loadAssetImage, promoteAsset, assetErrorInfo, assetLoadStatus } from './asset-loading.js';

/**
 * Leitor de sprites. Cada personagem pode registrar tiras de imagem com os
 * nomes do contrato de animação (anim.js). Para o que não tiver tira, o jogo
 * desenha o manequim: dá para aplicar a arte aos poucos, tira por tira.
 */
const REG = {}; // id do personagem → { nome da tira → { cv, n, size } }
const LIMITS = {};
const GROUPS = {};
const WARMUPS = {};
const WARM_PRIORITIES = {};
const VISIBLE = {}; // native body actually painted while its requested replacement may still be pending
const PREVIEW_VISIBLE = {}; // alternate preview last painted; P1's normal pose cannot replace this owner
const DEMANDED = {}; // latest visible/requested strip per facing pack; bounded by the existing cache budget
let access = 0;

function trimDecoded(id, keep) {
  const group = GROUPS[id] || id;
  const loaded = Object.entries(REG).filter(([pack]) => (GROUPS[pack] || pack) === group).flatMap(([, set]) => Object.values(set)).filter(s => s.lazy && s.cv);
  const limit = LIMITS[group] || Infinity;
  // A warm completion must not evict the current body while the native request
  // is being awaited/rendered. Keep at most `limit` current facing demands;
  // unused background results can discard themselves under a tight budget.
  const demanded = loaded.filter(s => DEMANDED[s.id] === s || (DEMANDED[s.id] && !DEMANDED[s.id].cv && VISIBLE[s.id] === s)).sort((a,b)=>b.used-a.used).slice(0,limit);
  const protectedStrips = new Set(demanded);
  if (!protectedStrips.size || DEMANDED[keep.id] === keep) protectedStrips.add(keep);
  const oldest = loaded.filter(s => !protectedStrips.has(s) && (s.pinIdle === false || s.name !== 'parado')).sort((a,b)=>a.used-b.used);
  while (loaded.length > limit && oldest.length) {
    releaseDecoded(oldest.shift());
    loaded.pop();
  }
}

// ImageBitmaps vindos do worker liberam a memória na hora, sem esperar o coletor.
const closeBitmap = cv => { if (typeof ImageBitmap !== 'undefined' && cv instanceof ImageBitmap) cv.close(); };
function releaseDecoded(s) {
  if(VISIBLE[s.id]===s)delete VISIBLE[s.id];
  if(DEMANDED[s.id]===s)delete DEMANDED[s.id];
  closeBitmap(s.cv);
  if (s.cvAlt !== s.cv) closeBitmap(s.cvAlt);
  s.cv = null;
  s.cvAlt = null;
  s.cvAltOf = null;
  s.framePalettes = null;
}

function setDecoded(s, cv, w, h) {
  s.used=++access; // completion order, not request order, determines cache recency
  s.cv = cv;
  s.n = Math.max(1, Math.round(w / h));
  s.size = h;
  trimDecoded(s.id, s);
}

const effectPack = s => s.id.startsWith('fx-') || s.id.endsWith('-fx') || s.name.startsWith('fx-');
const demandPriority = s => effectPack(s) ? 'background' : 'essential';
function lifecycle(s) {
  if(!s.controller || s.controller.signal.aborted)s.controller=new AbortController();
  return {signal:s.controller.signal,generation:s.generation||0};
}
const current=(s,job)=>!s.inactive && !job.signal.aborted && (s.generation||0)===job.generation;
function cancelStrip(s) {
  if(VISIBLE[s.id]===s)delete VISIBLE[s.id];
  if(DEMANDED[s.id]===s)delete DEMANDED[s.id];
  s.controller?.abort();s.generation=(s.generation||0)+1;
  s.loading=s.posterLoading=null;s.loadJob=null;s.prefetched=false;
  s.posterJob=null;clearPosterPalette(s);
}
function loadStrip(s,priority=demandPriority(s)) {
  if(s.inactive || s.cv)return Promise.resolve();
  if(s.failed && priority==='essential' && s.failurePriority==='background' && !s.demandRetried){
    // Opportunistic warming is not a real action request. The first demand can
    // recover once; failure of that bounded episode persists until selection retry.
    s.warmError=s.lastError;s.failed=false;s.demandRetried=true;
  }
  if(s.failed)return Promise.resolve();
  if(s.loading){if(priority==='essential'){if(s.loadJob)s.loadJob.priority='essential';if(spriteWorkerAvailable())promoteSpriteDecode(s.url,{urgent:DEMANDED[s.id]===s});else promoteAsset(s.url,{urgent:DEMANDED[s.id]===s});}return s.loading;}
  s.used=++access;const job=lifecycle(s);job.priority=priority;s.loadJob=job;
  const task=spriteWorkerAvailable()?loadStripOffThread(s,job,priority):loadStripOnMainThread(s,job);
  const loading=task.finally(()=>{if(s.loading===loading){s.loading=null;s.loadJob=null;}});
  s.loading=loading;
  if(priority==='essential'&&DEMANDED[s.id]===s){if(spriteWorkerAvailable())promoteSpriteDecode(s.url,{urgent:true});else promoteAsset(s.url,{urgent:true});}
  return loading;
}
function loadStripOffThread(s,job,priority) {
  const strength=s.material===false?0:materialStrength(s.id);
  return decodeStripOffThread(s.url,{strength,keyOut:!s.trueAlpha,signal:job.signal,priority,getPriority:()=>job.priority}).then(r=>{
    if(!current(s,job)){closeBitmap(r.bitmap);return;}
    if(r.material)noteMaterialOffThread();setDecoded(s,r.bitmap,r.w,r.h);s.lastError=null;
  },error=>{
    if(!current(s,job))return;
    s.workerError=assetErrorInfo(error);
    return loadStripOnMainThread(s,job);
  });
}
function loadStripOnMainThread(s,job) {
  return loadAssetImage(s.url,{signal:job.signal,priority:job.priority,timeoutMs:12000,onLoad:img=>{
    if(!current(s,job))return;
    s.loading=null;
    const pixels=s.trueAlpha?img:keyOut(img);
    setDecoded(s,s.material===false?pixels:applyFighterMaterial(pixels,s.id),img.naturalWidth||img.width,img.naturalHeight||img.height);s.lastError=null;
  }}).catch(error=>{if(current(s,job)){s.failed=true;s.failurePriority=job.priority;s.lastError=assetErrorInfo(error);}});
}
function demandStrip(s) { DEMANDED[s.id]=s;s.used=++access; }
function readyStrip(set,name,demand=true) {
  const s=set[name];if(!s)return null;if(demand)demandStrip(s);else s.used=++access;
  if(!s.cv){void loadStrip(s);return null;}return s;
}
// The shared transport scheduler bounds queueing, network and response bodies.
// Prefetch never gets essential priority and failures remain observable.
function cacheFiles(urls,id) {
  if(typeof fetch!=='function')return Promise.resolve();
  return Promise.all(urls.map(url=>{
    const s=Object.values(REG[id]||{}).find(s=>s.url===url);
    if(!s||s.inactive)return;
    const job=lifecycle(s);
    return fetchAssetBytes(url,{signal:job.signal,priority:'background'}).then(()=>{
      if(current(s,job))s.cacheError=null;
    },error=>{if(current(s,job)){s.prefetched=false;s.cacheError=assetErrorInfo(error);}});
  })).then(()=>{});
}
function loadPoster(s,priority='background') {
  if(s.inactive||!s.posterUrl||s.posterCv||s.posterFailed)return Promise.resolve();
  if(s.posterLoading){if(priority==='essential'){if(s.posterJob)s.posterJob.priority=priority;if(spriteWorkerAvailable())promoteSpriteDecode(s.posterUrl,{urgent:DEMANDED[s.id]===s});else promoteAsset(s.posterUrl,{urgent:DEMANDED[s.id]===s});}return s.posterLoading;}
  const job=lifecycle(s);job.priority=priority;s.posterJob=job;
  const accept=(cv,w,h)=>{
    if(!current(s,job)){closeBitmap(cv);return;}
    clearPosterPalette(s);s.posterCv=cv;s.posterSize=h;
    s.posterFrames=Math.max(1,Math.round(w/h));s.posterError=null;
  };
  const onMain=()=>loadAssetImage(s.posterUrl,{signal:job.signal,priority:job.priority,onLoad:img=>{
    if(!current(s,job))return;
    accept(s.material===false?img:applyFighterMaterial(img,s.id),img.naturalWidth||img.width,img.naturalHeight||img.height);
  }});
  // Previews are painted during cache misses too. Their material must follow
  // the native atlas through the worker, rather than initialize WebGL in a fight.
  const task=spriteWorkerAvailable()?decodeStripOffThread(s.posterUrl,{strength:s.material===false?0:materialStrength(s.id),keyOut:false,signal:job.signal,priority,getPriority:()=>job.priority})
    .then(r=>{if(r.material)noteMaterialOffThread();accept(r.bitmap,r.w,r.h);},error=>{
      if(!current(s,job))return;s.posterWorkerError=assetErrorInfo(error);return onMain();
    }):onMain();
  const loading=task.catch(error=>{if(current(s,job)){s.posterFailed=true;s.posterError=assetErrorInfo(error);}})
    .finally(()=>{if(s.posterLoading===loading){s.posterLoading=null;s.posterJob=null;}});
  s.posterLoading=loading;
  if(priority==='essential'&&DEMANDED[s.id]===s){if(spriteWorkerAvailable())promoteSpriteDecode(s.posterUrl,{urgent:true});else promoteAsset(s.posterUrl,{urgent:true});}
  return loading;
}

function clearPosterPalette(s) {
  const p=s.posterState;if(!p)return;
  p.inactive=true;p.controller?.abort();
  if(p.cvAlt!==p.cv)closeBitmap(p.cvAlt);
  s.posterState=null;
  if(PREVIEW_VISIBLE[s.id]===s)delete PREVIEW_VISIBLE[s.id];
}
function prunePosterPalettes(keep) {
  // Candidate palettes can finish while their episode still draws legacy art.
  // Count the new state before its worker job starts, as well as decoded/pending
  // states, so those candidates obey the same budget as actually painted ones.
  const palettes=Object.values(REG[keep.id]).filter(s=>s.posterState&&(s===keep||s.posterState.cvAlt||s.posterState.loading));
  const older=palettes.filter(s=>s!==keep&&s.name!=='parado'&&PREVIEW_VISIBLE[keep.id]!==s).sort((a,b)=>a.posterState.used-b.posterState.used);
  let count=palettes.length;while(count>4&&older.length){clearPosterPalette(older.shift());count--;}
}
function posterPalette(s,priority='background') {
  if(!s.posterCv)return null;
  const p=s.posterState??={cv:s.posterCv,id:s.id,size:s.posterSize||s.size};
  p.used=++access;
  prunePosterPalettes(s);
  if(p.cvAlt)return p.cvAlt;
  if(!spriteWorkerAvailable()||p.onMain)return altCanvas(p);
  if(!p.loading){
    const job=lifecycle(p);
    p.loading=decodeAltStripOffThread(s.posterUrl,{strength:s.material===false?0:materialStrength(s.id),keyOut:false,palette:paletteFor(s.id),blur:Math.round(p.size/36),signal:job.signal,priority})
      .then(r=>{if(current(p,job)&&s.posterState===p){p.cvAlt=r.bitmap;p.cvAltOf=p.cv;}else closeBitmap(r.bitmap);},()=>{if(current(p,job))p.onMain=true;})
      .finally(()=>{p.loading=null;});
  }else if(priority==='essential')promoteSpriteDecode(s.posterUrl);
  return null;
}
function posterSource(s, alt) {
  if (!alt) return s.posterCv;
  return posterPalette(s);
}

/** The first mirrored pose is ready before VS releases the fight. Subsequent
 * action previews use the same async palette path and retain the last pose. */
export async function prepareAlternatePreviews(ids) {
  const strips=[...new Set(ids)].map(id=>REG[id]?.parado).filter(s=>s&&!s.inactive);
  if(!strips.length)return true;
  const jobs=strips.map(async s=>{
    if(s.posterUrl){
      await loadPoster(s,'essential');posterPalette(s,'essential');
      await s.posterState?.loading;
      if(posterPalette(s,'essential'))return true;
    }
    await loadStrip(s,'essential');if(!s.cv)return false;
    altSource(s,'essential');await s.altLoading;
    return !!altSource(s,'essential');
  });
  // The same eligible legacy/HD alternatives as fighterSpriteReadiness: one
  // correctly coloured source is enough; optional HD must not block a match.
  return Promise.any(jobs.map(job=>job.then(ready=>{
    if(!ready)throw Error('Alternate idle unavailable');return true;
  }))).catch(()=>false);
}

/** Remove o fundo liso de uma tira: apaga, a partir das bordas, a cor do canto. */
function keyOut(img) {
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth || img.width;
  cv.height = img.naturalHeight || img.height;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0);
  const W = cv.width;
  const H = cv.height;
  const d = c.getImageData(0, 0, W, H);
  if (keyOutPixels(d.data, W, H)) c.putImageData(d, 0, 0);
  return cv;
}

const DEFAULT_ALT = { rotation: 150, neutralHue: 205, saturation: .42 };
const paletteFor = (id = '') => ALTERNATE_PALETTES[id] || ALTERNATE_PALETTES[id.replace(/-exclusive-\d+$/, '').replace(/-hd12(?:-esquerda)?$/, '').replace(/-esquerda$/, '')] || DEFAULT_ALT;

/**
 * Paleta alternativa para a luta espelhada (mesmo personagem dos dois lados).
 * Pele e tons bege ficam; cores saturadas mudam de matiz; branco e cinza
 * ganham um tom azulado; contorno preto não muda. Feita uma vez por tira.
 */
export function recolorAlt(px, id = '') {
  return recolorPixels(px, paletteFor(id));
}

/**
 * Tira com a paleta do espelho. Bitmaps do worker são recoloridos no worker:
 * até ficar pronta, devolve null e quem desenha repete o último quadro.
 */
function altSource(s,priority='background') {
  if (s.cvAlt && s.cvAltOf === s.cv) return s.cvAlt;
  if (!altOffThread(s)) return altCanvas(s);
  if (s.altFor !== s.cv) {
    const of = s.altFor = s.cv;
    const job=lifecycle(s);
    const strength = s.material === false ? 0 : materialStrength(s.id);
    s.altLoading=decodeAltStripOffThread(s.url, { strength, keyOut: !s.trueAlpha, palette: paletteFor(s.id), blur: Math.round(s.size / 36), signal:job.signal, priority }).then(r => {
      if (current(s,job)&&s.cv === of) { if (s.cvAlt !== s.cv) closeBitmap(s.cvAlt); s.cvAlt = r.bitmap; s.cvAltOf = of; }
      else closeBitmap(r.bitmap);
    }, () => { if(current(s,job))s.altOnMainThread = true; }).finally(() => { if (s.altFor === of){s.altFor = null;s.altLoading=null;} });
  }
  return null;
}
const altOffThread = s => !s.altOnMainThread && !!s.url && spriteWorkerAvailable();

// A normal bitmap alone cannot make an alternate costume eligible. Request its
// colour work while the selector keeps the available source for this episode.
function stripDrawable(s, alt) {
  if (!s) return false;
  if (!alt) return !!(s.cv || s.posterCv);
  if (s.cv && (!altOffThread(s) || altSource(s))) return true;
  if (s.posterCv) {
    if (!spriteWorkerAvailable() || s.posterState?.onMain) return true;
    return !!posterPalette(s);
  }
  return false;
}

function altCanvas(s) {
  if (s.cvAlt && s.cvAltOf === s.cv) return s.cvAlt;
  if (typeof document === 'undefined') return s.cv;
  const cv = document.createElement('canvas');
  cv.width = s.cv.width;
  cv.height = s.cv.height;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.drawImage(s.cv, 0, 0);
  const d = c.getImageData(0, 0, cv.width, cv.height);
  recolorAlt(d.data, s.id);
  c.putImageData(d, 0, 0);
  // Contorno luminoso: distingue o lado 2 mesmo em personagens de roupa bege ou marrom.
  const out = document.createElement('canvas');
  out.width = cv.width;
  out.height = cv.height;
  const o = out.getContext('2d');
  o.shadowColor = 'rgba(70, 200, 255, 0.95)';
  o.shadowBlur = Math.round(s.size / 36);
  o.drawImage(cv, 0, 0);
  o.drawImage(cv, 0, 0);
  s.cvAlt = out;
  s.cvAltOf = s.cv;
  return out;
}

// Dense strips stay as compressed images. Recolor only a visible cell, avoiding
// a 9216-pixel canvas and a second full atlas for a mirrored costume.
function denseAltFrame(s, index) {
  s.framePalettes ??= new Map();
  const cached = s.framePalettes.get(index);
  if (cached) { cached.used = ++access; return cached.cv; }
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s.size;
  cv.getContext('2d').drawImage(s.cv, index * s.size, 0, s.size, s.size, 0, 0, s.size, s.size);
  const colored = altCanvas({ cv, id: s.id, size: s.size });
  s.framePalettes.set(index, { cv: colored, used: ++access });
  while (s.framePalettes.size > 4) {
    const oldest = [...s.framePalettes].sort((a,b) => a[1].used - b[1].used)[0][0];
    s.framePalettes.delete(oldest);
  }
  return colored;
}

/**
 * Registra as tiras de um personagem.
 * @param {string} id id do personagem
 * @param {Object<string,string>} sheets nome da tira → URL (ou data URI) da imagem
 * @returns {Promise<void>}
 */
export function registerSprites(id, sheets, options = {}) {
  REG[id] ??= {};
  const group = GROUPS[id] = options.cacheGroup || id;
  const limit = options.maxDecoded || Infinity;
  LIMITS[group] = options.cacheGroup ? Math.min(LIMITS[group] || Infinity, limit) : limit;
  const preload = new Set(options.preload || ['parado']);
  WARMUPS[id] = options.warmupNames ? [...options.warmupNames] : undefined;
  WARM_PRIORITIES[id] = options.warmupPriority;
  for (const [name, url] of Object.entries(sheets)) {
    REG[id][name] = { id, name, url, n: options.frames || 1, size: options.cellSize || CELL, cv: null, lazy: !!options.lazy, trueAlpha: !!options.trueAlpha, used: 0, inactive: false, pinIdle: options.pinIdle !== false, material: options.material !== false, warmAll: !!options.warmAll, warmRest: options.warmRest !== false, cacheWarmup: options.cacheWarmup !== false, optionalWarmup: !!options.optionalWarmup, preloadPoster: Array.isArray(options.preloadPosters) ? options.preloadPosters.includes(name) : options.preloadPosters !== false, posterUrl: options.posters?.[name] };
  }
  if (options.lazy && options.prefetch !== false) {
    for (const s of Object.values(REG[id])) s.prefetched = true;
    void cacheFiles(Object.values(sheets), id);
  }
  return Promise.all(Object.values(REG[id]).filter(s => !options.lazy || preload.has(s.name)).map(s=>loadStrip(s,s.name==='parado'?demandPriority(s):'background')));
}

/**
 * Prepara só os pacotes que a luta vai usar: decodifica as tiras básicas e
 * baixa o resto em segundo plano. Pacotes não registrados são ignorados.
 * @param {string[]} ids pacotes de sprite (personagem, efeitos, lado esquerdo)
 * @param {string[]} names tiras que precisam estar prontas antes da luta
 * @param {{activate?:boolean}} options false for supplemental preloads in the current selection
 * @returns {Promise<void>}
 */
export function prepareSprites(ids, names, { activate = true, retry = false } = {}) {
  const jobs = [];
  if(retry)resetSpriteWorker();
  if (activate) {
    const active = new Set(ids);
    for (const [id,set] of Object.entries(REG)) for (const s of Object.values(set)) {
      const inactive = !active.has(id);
      if(inactive&&!s.inactive)cancelStrip(s);
      s.inactive=inactive;
      if (s.inactive) {
        releaseDecoded(s);
        closeBitmap(s.posterCv);
        s.posterCv = s.posterState = null;
      }
    }
  }
  // Baixa primeiro as tiras que toda luta usa, dos dois lados, e só depois o resto.
  const later = [];
  for (const id of ids) {
    const set = REG[id];
    if (!set || (!activate&&Object.values(set).every(s=>s.inactive))) continue;
    for(const s of Object.values(set)){
      if(retry)cancelStrip(s);
      if(retry)s.altOnMainThread=false;
      s.inactive=false;s.failed=false;s.posterFailed=false;s.failurePriority=null;s.demandRetried=false;
    }
    // Essential bodies/previews enqueue before any compressed cache warmup.
    for(const s of Object.values(set))if(s.posterUrl&&s.preloadPoster)jobs.push(optionalWarmup(loadPoster(s,s.name==='parado'&&!effectPack(s)?'essential':'background')));
    const warmNames = names ?? WARMUPS[id] ?? ['parado', 'andar', 'golpe-5L', 'defesa-em-pe', 'dano-alto'];
    for(const name of warmNames)if(set[name]){const s=set[name],job=loadStrip(s,WARM_PRIORITIES[id]||(name==='parado'?demandPriority(s):'background'));jobs.push(s.optionalWarmup?optionalWarmup(job):job);}
    const pending = Object.values(set).filter(s => s.lazy && s.cacheWarmup && !s.prefetched).sort((a, b) => warmRank(a.name) - warmRank(b.name));
    const warmAll = Object.values(set).some(s => s.warmAll);
    const first = warmAll ? pending : pending.filter(s => warmRank(s.name) < WARM_FIRST.length);
    const rest = warmAll ? [] : pending.filter(s => !first.includes(s));
    for (const s of first) s.prefetched = true;
    const warming = cacheFiles(first.map(s => s.url), id);
    if (warmAll) jobs.push(warming);
    const allowedRest = rest.filter(s => s.warmRest);
    if (allowedRest.length && !saveData()) later.push([id, allowedRest]);
  }
  for (const [id, rest] of later) {
    for (const s of rest) s.prefetched = true;
    void cacheFiles(rest.map(s => s.url), id);
  }
  return Promise.all(jobs).then(() => {});
}

// Ordem de aquecimento do cache: movimentação, defesa, dano e golpes normais.
const WARM_FIRST = ['parado', 'transformacao', 'andar', 'golpe-5L', 'defesa-em-pe', 'dano-alto', 'andar-tras', 'correr', 'pulo', 'agachar',
  'golpe-5M', 'golpe-5H', 'golpe-2L', 'golpe-2M', 'golpe-2H', 'golpe-jL', 'golpe-jM', 'golpe-jH',
  'defesa-agachado', 'dano-baixo', 'dano-no-ar', 'caido', 'levantar', 'recuo'];
const warmRank = name => { const i = WARM_FIRST.indexOf(name); return i < 0 ? WARM_FIRST.length : i; };
// Modo de economia de dados: o restante é baixado só quando o golpe aparece.
const saveData = () => !!globalThis.navigator?.connection?.saveData;

// Supplemental HD art may finish in the background; the complete legacy kit
// remains available if its network request has not settled by the versus screen.
function optionalWarmup(job) {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, 8000);
    job.then(() => { clearTimeout(timer); resolve(); }, () => { clearTimeout(timer); resolve(); });
  });
}

/** Pacotes de sprite de um personagem: arte, efeitos e arte própria de cada lado. */
export function spritePacksFor(ch) {
  const exclusive = Object.values(FIGHTER_EXCLUSIVE_ART[ch.id] || {}).map(item => item.pack);
  const bases = [...characterSpriteBases(ch), ...authoredActionPacks(ch, HERO_ART_ACTIONS), ...exclusive];
  return [...new Set(bases.flatMap(id => [id, id + '-fx', 'fx-' + id]))];
}

/**
 * Desenha uma vez, em 1 pixel, cada tira já decodificada dos pacotes: o navegador
 * sobe a textura para a GPU agora (tela de versus) e não no primeiro golpe.
 */
export function warmSprites(c, ids) {
  c.save();
  c.globalAlpha = 1;
  for (const id of ids) for (const s of Object.values(REG[id] || {})) {
    for (const cv of [s.cv, s.cvAlt]) if (cv && cv.width > 0) c.drawImage(cv, 0, 0, 1, 1, 0, 0, 1, 1);
  }
  c.restore();
}

export const hasSprites = (id) => !!REG[id] && Object.keys(REG[id]).length > 0;
export const spriteNames = (id) => Object.keys(REG[id] || {});
export const hasSpriteStrip = (id, name) => !!REG[id] && !!readyStrip(REG[id], name);
export const decodedSpriteNames = id => Object.values(REG[id] || {}).filter(s => s.cv).map(s => s.name);

/** Draw an isolated effect cell. All coordinates are visual only. */
export function drawSpriteEffect(c, id, name, progress, x, y, width = 240, height = width) {
  const s = REG[id] && readyStrip(REG[id], name);
  if (!s) return false;
  const i = Math.max(0, Math.min(s.n - 1, Math.floor(progress * s.n)));
  c.drawImage(s.cv, i * s.size, 0, s.size, s.size, x - width / 2, y - height / 2, width, height);
  return true;
}

function attackEffects(c, f) {
  if (f.ch.spriteProfile !== 'ten-frame' || f.state !== 'attack') return;
  const m = f.move;
  if (m.weapon === 'ak') {
    const at = m.spawn.map(s => s.at).filter(at => at <= f.sf).at(-1);
    if (at != null && f.sf - at < 6) drawSpriteEffect(c, f.ch.id, 'fx-ak-disparo', (f.sf - at) / 6, 205, -395, 180);
  }
  for (const h of m.hits) if (f.sf >= h.from && f.sf <= h.to + 3) {
    const stomp = m.fx === 'stomp';
    drawSpriteEffect(c, f.ch.id, stomp ? 'fx-pisao' : 'fx-chute', (f.sf - h.from) / Math.max(1, h.to - h.from + 4), h.box.x + h.box.w / 2, stomp ? -35 : -(h.box.y + h.box.h / 2), stomp ? 350 : 280);
    break;
  }
}

/** Camada independente (ajudante/efeito), com recorte único por tira e escala proporcional. */
export function drawSpriteLayer(c, id, name, index, { x, y, w, h, face = 1, anchor = 'center', crop = [0, 0, CELL, CELL] }) {
  const s = REG[id] && readyStrip(REG[id], name);
  if (!s) return false;
  const i = Math.max(0, Math.min(s.n - 1, Math.floor(index)));
  const [cx, cy, cw, ch] = crop;
  const scale = Math.min(w / cw, h / ch);
  const dw = cw * scale, dh = ch * scale, ratio = s.size / CELL;
  const dx = anchor === 'left' ? 0 : -dw / 2;
  const dy = anchor === 'bottom' ? -dh : -dh / 2;
  c.save();
  c.translate(x, y);
  c.scale(face, 1);
  c.drawImage(s.cv, i * s.size + cx * ratio, cy * ratio, cw * ratio, ch * ratio, dx, dy, dw, dh);
  c.restore();
  return true;
}

/** Map a dense solid rectangle onto a collider, retaining the complete alpha cell. */
export function spriteMappedBox(rect, box) {
  const [x,y,w,h] = rect, sx = box.w/w, sy = box.h/h;
  return [box.x-x*sx,box.y-y*sy,CELL*sx,CELL*sy];
}
export function drawSpriteMapped(c, id, name, index, rect, box) {
  const s = REG[id] && readyStrip(REG[id],name);
  if (!s) return false;
  const i = Math.max(0,Math.min(s.n-1,Math.floor(index)));
  c.drawImage(s.cv,i*s.size,0,s.size,s.size,...spriteMappedBox(rect,box));
  return true;
}

/** Draw a separate effect layer; coordinates are local to the caller. */
export function drawEffect(c, id, name, p, x, y, w, h = w) {
  const s = REG['fx-' + id] && readyStrip(REG['fx-' + id], name);
  if (!s) return false;
  const i = Math.min(s.n - 1, Math.max(0, Math.floor(p * s.n)));
  c.drawImage(s.cv, i * s.size, 0, s.size, s.size, x, y, w, h);
  return true;
}

/**
 * Substitutos para as animações que a prancheta ainda não tem: usa uma tira
 * parecida do mesmo personagem, com um ajuste de pose (inclinar, deitar,
 * girar). Assim o personagem nunca vira manequim no meio da luta.
 */
const FALLBACK = {
  'defesa-em-pe': ['parado', 0.1, 'guard'], 'defesa-agachado': ['agachar', 0.6, 'guard'], 'defesa-no-ar': ['pulo', 0.3, 'guard'],
  'dano-alto': ['parado', 0.1, 'hurt'], 'dano-baixo': ['agachar', 0.3, 'hurt'], 'dano-no-ar': ['pulo', 0.6, 'spin'],
  caido: ['parado', 0.1, 'lie'], levantar: ['agachar', 0.5, null], tonto: ['parado', 0.1, 'dizzy'],
  vitoria: ['parado', 0.5, null], recuo: ['andar', null, 'back'],
};

function pickStrip(set, a, f) {
  // a ficha do personagem pode dizer qual tira do kit cada animação usa
  const alias = f.ch.spriteAlias?.[a.name];
  const base = a.name.replace(/-turbo$/, '');
  const desired = set[alias] || set[a.name] || (base !== a.name && set[base]);
  if(desired)demandStrip(desired);
  // The temporary idle fallback must not take ownership from the action whose
  // native source is still loading, or that source could evict itself forever.
  const ready = name => readyStrip(set,name,!desired);
  const aliased = alias && ready( alias);
  if (aliased) return { s: aliased, p: a.p, fx: null };
  const exact = ready( a.name);
  if (exact) return { s: exact, p: a.p, fx: null };
  // A registered variant owns its request while loading. Requesting its base
  // here can evict the variant from a one-strip cache before the next render.
  const baseStrip = base !== a.name && (!set[a.name] || set[a.name].failed) && ready( base);
  if (baseStrip) return { s: baseStrip, p: a.p, fx: null };
  const requested = desired;
  if(requested?.posterUrl&&!requested.posterCv)void loadPoster(requested,demandPriority(requested));
  if (requested?.posterCv) return { s: requested, p: a.p, fx: null, poster: true };
  if (set[a.name]?.lazy) {
    const idle = ready( 'parado');
    return idle ? { s: idle, p: 0, fx: null, waiting: true } : { waiting: true };
  }
  // Elenco ainda sem caminhada reversa: reproduzir o ciclo comum ao contrário.
  const walking = a.name === 'andar-tras' && ready( 'andar');
  if (walking) {
    return { s: walking, p: Math.max(0, Math.min(0.999, 1 - a.p)), fx: null };
  }
  const fb = FALLBACK[a.name];
  const fallback = fb && ready( fb[0]);
  if (fallback) return { s: fallback, p: fb[1] ?? a.p, fx: fb[2] };
  if (a.name.startsWith('golpe-') && f.move) {
    const m = f.move;
    const key = m.air ? 'pulo' : m.type === 'super' ? 'golpe-SA3' : m.btn === 'H' || m.type === 'special' ? 'golpe-5H' : 'golpe-5L';
    const alt = ready( key) || ready( 'golpe-5H') || ready( 'golpe-5L');
    if (alt) return { s: alt, p: m.air ? 0.4 : a.p, fx: null };
  }
  const throwFallback = a.name.startsWith('golpe-throw') && ready( 'golpe-5L');
  if (throwFallback) return { s: throwFallback, p: 0.5, fx: null };
  const idle = ready( 'parado');
  return idle ? { s: idle, p: 0, fx: null } : null;
}

/**
 * Desenha o lutador com sprite, se o personagem tiver tiras registradas.
 * O contexto deve estar na origem do lutador (pés), já espelhado pelo lado.
 * @returns {boolean} true se desenhou
 */
export function spriteSetId(f) {
  return f.ch.spriteFacingPacks?.[f.face < 0 ? 'left' : 'right'] || f.ch.id;
}

const selectAuthoredAction = createAuthoredActionSelector();
const selectExclusiveAction = createAuthoredActionSelector();
const LAST = new WeakMap(); // lutador → último quadro desenhado (só visual)
const DRAWN = new WeakMap(); // landmarks of the exact sample that reached the canvas
const PRESENTATION = new WeakMap(); // read-only QA: the atlas/cell actually painted
const CROUCH_CONTINUATION = new WeakMap(); // approved low endpoint → held stance

/** The authored sample actually drawn this tick, never the requested/legacy pose. */
export function getDrawnAuthoredAction(f, expectedAction) {
  const sample = DRAWN.get(f.spriteSource || f);
  if (!sample || sample.face !== f.face || sample.state !== f.state || sample.sf !== f.sf || sample.move !== f.move || sample.action !== expectedAction) return null;
  return sample;
}

export function getSpriteAttachment(f, name, expectedAction) {
  return spriteAttachmentPoint(getDrawnAuthoredAction(f, expectedAction), name);
}

export function drawSprite(c, f, frame, presentation) {
  if (!presentation) f = evadeView(f);
  if (!presentation && f.ch.spritePushSteps) f = pushedWalkView(f);
  const callerFace=f.face;
  if(presentation?.sprite){
    const pose=presentation.sprite;
    f={...f,face:pose.face??f.face,spriteSource:f.spriteSource||f,spriteThrowPose:pose,
      ...(pose.forwardArt?{throwDir:1}:{})};
  }
  const owner = f.spriteSource || f, previous = DRAWN.get(owner);
  let low = CROUCH_CONTINUATION.get(owner);
  if (f.state !== 'crouch' || low && f.sf < low.sf) {
    CROUCH_CONTINUATION.delete(owner); low = null;
  }
  if (f.state === 'crouch' && previous?.state === 'attack' &&
      previous.move?.crouch && previous.item.timeline?.endPosture === 'crouch') low = { action: previous.action, move: previous.move, sf: f.sf };
  if (low) { low.sf = f.sf; CROUCH_CONTINUATION.set(owner, low); }
  DRAWN.delete(owner);
  const candidate = authoredCrouchHoldView(f, low, HERO_ART_ACTIONS) || authoredActionView(f, frame, HERO_ART_ACTIONS);
  const exact = candidate && REG[candidate.item.pack]?.[candidate.animation.name];
  // Request only the exact approved strip. Its loader never borrows another move.
  if(exact){demandStrip(exact);if(!exact.cv)void loadStrip(exact);}
  const selected = selectAuthoredAction(f, candidate, stripDrawable(exact, f.alt));
  if (selected?.item.timeline?.endPosture === 'crouch') {
    const crouch = REG[spriteSetId(f)]?.agachar;
    if (crouch && !crouch.cv && !crouch.failed) void loadStrip(crouch);
  }
  if (selected) f = selected.fighter;
  let exclusive;
  if (f.state === 'attack') {
    const item = FIGHTER_EXCLUSIVE_ART[f.ch.id]?.['golpe-' + f.moveKey];
    const valid = item?.timeline?.sfToDrawing?.length > 0 && item.frames > 0;
    const name = item?.strip || 'golpe-' + f.moveKey;
    const strip = valid && REG[item.pack]?.[name];
    if(strip){demandStrip(strip);if(!strip.cv)void loadStrip(strip);}
    const candidate = valid ? { item, animation: { name } } : null;
    const chosen = selectExclusiveAction(f, candidate, stripDrawable(strip, f.alt));
    exclusive = chosen?.item;
  }
  const set = REG[exclusive?.pack || spriteSetId(f)];
  if (!set) return false;
  const a = exclusive ? { name: exclusive.strip || 'golpe-' + f.moveKey, p: 0 }
    : selected?.holdingCrouch ? { ...selected.animation } : paiAnimation(f, frame, animFor(f, frame));
  if (!selected?.holdingCrouch) a.p = spriteProgress(f, a);
  if (exclusive) {
    const timeline = exclusive.timeline?.sfToDrawing;
    const sf = Math.max(0, Math.min(timeline.length - 1, Math.floor(f.sf || 0)));
    a.p = (timeline[sf] + .001) / exclusive.frames;
  }
  // The simulation correctly resets crouch SF. A recovery that has already
  // settled low must not replay the legacy standing→crouching descent.
  if (low && !selected && a.name === 'agachar' && set.agachar?.n) {
    const n = set.agachar.n, index = Math.min(n - 1, f.ch.spriteCrouchHoldFrame ?? n - 1);
    a.p = (index + .001) / n;
  }
  let pick = pickStrip(set, a, f);
  // Enquanto uma tira ainda decodifica, repete o último quadro desenhado em vez
  // de pular para a pose parada ou para o boneco desenhado em código.
  const sampleOwner = f.spriteSource || f;
  const last = LAST.get(sampleOwner);
  if ((!pick || pick.waiting) && last?.set === set && last.s.cv) pick = last;
  if (!pick?.s) return false;
  let count = pick.poster ? pick.s.posterFrames || 1 : pick.s.n;
  let i = pick.i ?? Math.min(count - 1, Math.max(0, Math.floor(pick.p * count)));
  let denseAlt = !pick.poster && f.alt && pick.s.n >= 12 && pick.s.material === false && typeof document !== 'undefined' && !altOffThread(pick.s);
  let source = pick.poster ? posterSource(pick.s, f.alt) : denseAlt ? denseAltFrame(pick.s, i) : f.alt ? altSource(pick.s) : pick.s.cv;
  // An alternate-color native bitmap can arrive later than its normal one.
  // Keep advancing this action's recolored preview rather than showing the
  // previous move while that worker request is pending.
  if (!source && f.alt && !pick.poster && pick.s.posterCv) {
    const preview = posterSource(pick.s, true);
    if (preview) {
      pick = { ...pick, poster: true };
      count = pick.s.posterFrames || 1;
      i = Math.min(count - 1, Math.max(0, Math.floor(pick.p * count)));
      denseAlt = false; source = preview;
    }
  }
  // Paleta do espelho ainda no worker: mantém o último quadro já colorido.
  // (Um ImageBitmap liberado fica com largura 0 e não pode mais ser desenhado.)
  if (!source && last?.set === set && last.source?.width > 0) {
    pick = last; i = last.i; denseAlt = last.denseAlt; source = last.source;
  }
  if (!source) return false;
  const { s, fx } = pick;
  const authored = pick === last ? last.authored : selected?.item;
  if (!pick.waiting && pick !== last) LAST.set(sampleOwner, { set, s, i, p: pick.p, fx, poster: pick.poster, source, denseAlt, authored });
  // correção por tira: algumas pranchas vieram desenhadas maiores ou menores
  const size = CELL * (exclusive?.runtimeScale || f.ch.spriteScale || 1) * (exclusive ? 1 : f.ch.spriteStripScale?.[s.id]?.[s.name] || 1);
  c.save();
  // A visual turn uses the actual lateral pack when one exists. Correct the
  // caller's physical mirror before the existing native-left cancellation.
  if(f.face!==callerFace)c.scale(-1,1);
  if (f.ch.spriteProfile === 'ten-frame' && f.state === 'attack' && f.move?.weapon === 'ak') {
    const at = f.move.spawn.filter(shot => shot.at <= f.sf).at(-1)?.at;
    const recoil = at == null ? 0 : Math.max(0, 1 - (f.sf - at) / 4);
    c.translate(-5 * recoil, 0);
    c.rotate(-0.008 * recoil);
  }
  if (fx === 'hurt' || fx === 'dizzy') {
    c.translate(-14, 0);
    c.rotate(-0.16 + (fx === 'dizzy' ? Math.sin(frame * 0.2) * 0.06 : 0));
  } else if (fx === 'guard') {
    c.translate(-8, 0);
    c.rotate(-0.05);
  } else if (fx === 'lie') {
    // deitado: o corpo fica centrado sobre o lutador, com a cabeça para trás
    c.translate(230, -70);
    c.rotate(-Math.PI / 2);
  } else if (fx === 'spin') {
    c.translate(0, -220);
    c.rotate(-0.9 - Math.max(-0.6, Math.min(0.6, -f.vy * 0.03)));
    c.translate(0, 220);
  }
  // Cancel the caller's facing mirror for independently drawn left-facing art.
  if (f.face < 0 && f.ch.spriteFacingPacks?.left) c.scale(-1, 1);
  if (s.name === 'recuo' && f.state === 'backdash') c.translate(0, retreatOffset(s.id, i, size));
  const sourceCell = pick.poster ? s.posterSize || s.size : s.size;
  c.drawImage(source, denseAlt ? 0 : i * sourceCell, 0, sourceCell, sourceCell, -size * FOOT.x, -size * FOOT.y, size, size);
  if(f.alt){if(pick.poster)PREVIEW_VISIBLE[s.id]=s;else delete PREVIEW_VISIBLE[s.id];}
  VISIBLE[s.id]=s;
  PRESENTATION.set(owner, { pack: s.id, action: s.name, index: i, preview: !!pick.poster,
    requested: a.name, state: f.state, sf: f.sf, face: f.face, cell: sourceCell,gripPhase:presentation?.phase });
  attackEffects(c, f);
  if (fx === 'guard') {
    // escudo de defesa desenhado pelo jogo
    c.globalAlpha = 0.5;
    c.strokeStyle = '#7fd4ff';
    c.lineWidth = 10;
    c.beginPath();
    c.arc(60, -260, 170, -1.1, 1.1);
    c.stroke();
    c.globalAlpha = 1;
  }
  c.restore();
  // A delayed decode or alternate palette can retain an older frame; use its
  // metadata rather than the frame requested by the current simulation clock.
  if (!fx && authored && s.id === authored.pack) {
    DRAWN.set(sampleOwner, { action: selected?.holdingCrouch ? 'agachar' : s.name, sourceAction: s.name,
      holdingCrouch: !!selected?.holdingCrouch, face: f.face, state: f.state, sf: f.sf, move: f.move, index: i, size,
      nativeLeft: f.face < 0 && !!f.ch.spriteFacingPacks?.left, attachments: authored.attachments, item: authored });
  }
  return true;
}

/** Read-only diagnostics for art QA; never alters loading or simulation. */
export function spriteLoadStatus(id) { return Object.fromEntries(Object.entries(REG[id] || {}).map(([name,s]) => [name, s.failed ? 'failed' : s.cv ? 'decoded' : s.loading ? 'loading' : 'registered'])); }

/** The image that reached the canvas, including coherent low-resolution clips. */
export function spritePresentationStatus(f) { const v=PRESENTATION.get(f.spriteSource || f);return v?{...v}:null; }

/** Exact idle readiness; registration/placeholder is never enough. */
export function spriteReadiness(ids) {
  const packs=[...new Set(ids)].map(id=>{
    const s=REG[id]?.parado;
    const native=!!s?.cv,preview=!!s?.posterCv&&s.posterSize>0;
    return {id,ready:native||preview,native,preview,degraded:!native&&preview,
      pending:!!(s?.loading||s?.posterLoading),failed:!!s&&(!!s.failed||!!s.posterFailed),
      errors:s?[s.lastError,s.posterError,s.workerError,s.cacheError].filter(Boolean):[],registered:!!s};
  });
  return {ready:packs.length>0&&packs.every(p=>p.ready),degraded:packs.some(p=>p.degraded),pending:packs.some(p=>p.pending),failed:packs.some(p=>p.failed),packs};
}
export function fighterSpriteReadiness(ch,face=1) {
  const direction=face<0?'left':'right';
  const ids=[spriteSetId({ch,face}),HERO_ART_ACTIONS[ch.id]?.parado?.[direction]?.pack].filter(Boolean);
  const summary=spriteReadiness(ids);
  // For packs with an explicit opening set, let the visible facing finish
  // decoding before VS releases the match. A failed native request can still
  // use its preview, and background jobs for other facings never block play.
  const openingPending = ids.some(id => WARMUPS[id]?.some(name => {
    const strip = REG[id]?.[name];
    return strip?.loading && !strip.cv;
  }));
  const missingLayers = Object.entries(ch.spriteWarmupByPack || {}).flatMap(([id, pack]) =>
    pack.required ? pack.names.filter(name => !REG[id]?.[name]?.cv).map(name => id + '/' + name) : []);
  return {...summary, openingPending, missingLayers, ready:!openingPending && !missingLayers.length && summary.packs.some(p=>p.ready),degraded:!summary.packs.some(p=>p.native)&&summary.packs.some(p=>p.preview)};
}
export const spriteLoadingDiagnostics=()=>({transport:assetLoadStatus(),packs:Object.fromEntries(Object.keys(REG).map(id=>[id,{...spriteReadiness([id]).packs[0],strips:Object.fromEntries(Object.entries(REG[id]).map(([name,s])=>[name,{url:s.url,posterUrl:s.posterUrl,inactive:s.inactive,generation:s.generation||0,used:s.used,demanded:DEMANDED[s.id]===s,visible:VISIBLE[s.id]===s,priority:s.loadJob?.priority,failurePriority:s.failurePriority,demandRetried:!!s.demandRetried,warmError:s.warmError,prefetched:!!s.prefetched,decoded:!!s.cv,preview:!!s.posterCv,pending:!!(s.loading||s.posterLoading),failed:!!s.failed,posterFailed:!!s.posterFailed,errors:[s.lastError,s.posterError,s.workerError,s.cacheError].filter(Boolean)}]))}]))});

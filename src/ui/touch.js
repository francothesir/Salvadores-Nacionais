import { ptext, ptextWidth } from '../render/retro-ui.js';
import { SYS } from '../data/system.js';
import { captureCombatInput } from './devices.js';
import { createMobileHud } from './mobile-hud.js';
import { createPadGesture, movePadGesture, resizePadGesture } from './touch-gesture.js';
import { applyLandscapeTouchLayout } from './touch-layout.js';
import { lessonPrompt, TOUCH_LESSON_KEYS } from './lessons.js';
const BUTTONS = [['G','DEFESA','tb-g'],['S','ESPECIAL','tb-s'],['X','SUPER','tb-x'],['L','LEVE','tb-l'],['M','MÉDIO','tb-m'],['H','FORTE','tb-h'],['T','AGARRAR','tb-t']];

export function createTouch(devices, root = document.body) {
  const wrap = document.createElement('div'); wrap.id = 'touch';
  wrap.innerHTML = `<div id="arcade-deck" aria-hidden="true"></div><div id="dpad" aria-label="Direcional"><i class="a up">▲</i><i class="a down">▼</i><i class="a left">◀</i><i class="a right">▶</i><b id="knob"></b></div>
    <div id="btns">${BUTTONS.map(([k,label,cls])=>`<button class="tb ${cls}" data-k="${k}">${label}</button>`).join('')}</div>
    <button id="question" class="tb" data-k="question">QUESTIONAR</button><button id="tpause" data-k="start" aria-label="Pausar">II</button>
    <details id="training-tools"><summary>Treino</summary><div><button data-k="boxes">Caixas</button><button data-k="dummy">Boneco</button><button data-k="level">CPU</button><button data-k="reset">Reiniciar</button></div></details>
    <div id="lesson-panel" role="status"><span></span><button data-k="skip">Pular etapa</button></div>
    <div id="arcade-caption" aria-hidden="true">SALVADORES NACIONAIS <span>ARCADE • TOQUE PARA LUTAR</span></div>`;
  root.append(wrap); const syncHud = createMobileHud(wrap); devices.touch = {};
  const superButton = wrap.querySelector('[data-k="X"]');
  const active = new Map(); let padPointer = null, padGesture = null, app = null;
  const set = (key, value, capture = true) => { if (value && !devices.touch[key]) devices.pressed[key] = true; devices.touch[key] = value; if (capture) captureCombatInput(devices); };
  const viewOrientation=()=>window.screen?.orientation?.angle??window.orientation??(innerHeight>innerWidth?'portrait':'landscape');
  const keys = key => key === 'question' ? ['G','T'] : [key];
  const reset = () => { active.clear(); devices.touch = {}; captureCombatInput(devices); padPointer = null; padGesture = null; wrap.querySelectorAll('.on').forEach(el=>el.classList.remove('on')); wrap.querySelector('#knob').style.transform=''; };
  const orientation = () => {
    if (!app) return;
    reset();
    if (document.hidden) app.interrupt('hidden');
    else app.releaseInterruption();
  };
  const show = () => { if(document.documentElement.classList.contains('touch'))return;document.documentElement.classList.add('touch');orientation(); };
  for (const el of wrap.querySelectorAll('button')) {
    const key=el.dataset.k,pointerClicks=new Map();
    if(el.classList.contains('tb')) {
      const full=el.textContent, short=({G:'DEF',S:'ESP'})[key]||full;
      const text=document.createElement('span');text.className='arcade-control-text';text.textContent=full;
      const art=document.createElement('canvas');art.className='arcade-control-label';art.setAttribute('aria-hidden','true');
      art.width=ptextWidth(short,2)+8;art.height=30;
      ptext(art.getContext('2d'),short,art.width/2,15,2,key==='X'?'gold':'cream','center');
      el.setAttribute('aria-label',full);el.replaceChildren(text,art);
    }
    el.addEventListener('pointerdown',e=>{
      if (wrap.dataset.live !== 'true') return;
      for(const [id,at] of pointerClicks)if(!active.has(id)&&performance.now()-at>1000)pointerClicks.delete(id);
      pointerClicks.set(e.pointerId,performance.now());
      e.preventDefault(); el.setPointerCapture(e.pointerId); active.set(e.pointerId,key); el.classList.add('on');
      for (const k of keys(key)) set(k,true);
    });
    const pulse=()=>{
      if (wrap.dataset.live !== 'true') return;
      // The combat queue preserves both edges even between simulation ticks.
      const token=Symbol(key);active.set(token,key);
      for(const k of keys(key))set(k,true);
      active.delete(token);
      for(const k of keys(key))if(![...active.values()].some(other=>keys(other).includes(k)))set(k,false);
    };
    el.addEventListener('click',e=>{
      // Deduplicate only a press actually observed here. Click-only assistive
      // activation is valid even with detail=1 and no pointerdown.
      const compatibilityClick=e.pointerId==null&&e.detail>0&&[...pointerClicks.values()].some(at=>performance.now()-at<1000);
      if(pointerClicks.has(e.pointerId)||compatibilityClick){
        if(compatibilityClick)pointerClicks.clear();else pointerClicks.delete(e.pointerId);
        e.preventDefault();return;
      }
      e.preventDefault();pulse();
    });
    for(const type of ['keydown','keyup'])el.addEventListener(type,e=>{
      if(!['Enter',' '].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      if(type==='keydown'&&!e.repeat)pulse();
    });
    const up=e=>{
      if (!active.has(e.pointerId)) return;
      if(e.type==='pointerup')pointerClicks.set(e.pointerId,performance.now());else pointerClicks.delete(e.pointerId);
      e.preventDefault(); active.delete(e.pointerId);
      for (const k of keys(key)) if (![...active.values()].some(other=>keys(other).includes(k))) set(k,false);
      if (![...active.values()].includes(key)) el.classList.remove('on');
    };
    for (const ev of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(ev,up);
  }
  const pad=wrap.querySelector('#dpad'),knob=wrap.querySelector('#knob');
  const dirs=e=>{
    if(!padGesture)return;
    const angle=viewOrientation();if(padGesture.orientation!==angle)resizePadGesture(padGesture,angle);
    const {dx,dy}=movePadGesture(padGesture,e);
    const len=Math.hypot(dx,dy),on=len>.22,nx=on?dx/len:0,ny=on?dy/len:0;
    set('left',nx<-.38,false);set('right',nx>.38,false);set('up',ny<-.38,false);set('down',ny>.38,false);captureCombatInput(devices);
    knob.style.transform=`translate(${nx*Math.min(1,len)*32}%, ${ny*Math.min(1,len)*32}%)`;
  };
  pad.addEventListener('pointerdown',e=>{if(padPointer!==null||wrap.dataset.live!=='true')return;e.preventDefault();padPointer=e.pointerId;padGesture=createPadGesture(pad.getBoundingClientRect(),e,viewOrientation());pad.setPointerCapture(e.pointerId);dirs(e);});
  pad.addEventListener('pointermove',e=>{if(e.pointerId===padPointer)dirs(e);});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(ev,e=>{if(e.pointerId!==padPointer)return;padPointer=null;padGesture=null;for(const k of ['left','right','up','down'])set(k,false);knob.style.transform='';});
  // Safari gesture events supplement touch-action for pinch/double-tap protection.
  const blockGesture = e => { if (document.documentElement.classList.contains('touch')) e.preventDefault(); };
  for (const event of ['gesturestart','gesturechange','gestureend']) document.addEventListener(event,blockGesture,{passive:false});
  root.addEventListener('dblclick',blockGesture,{passive:false});
  wrap.addEventListener('touchstart',e=>{if(wrap.dataset.live==='true'&&e.target.closest('#dpad,.tb,#tpause'))e.preventDefault();},{passive:false});
  wrap.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('touchstart',show,{once:true,passive:true});
  // A resize must neither drop the finger nor turn a held axis into a diagonal.
  const resizeGesture=()=>resizePadGesture(padGesture,viewOrientation());
  window.addEventListener('resize',resizeGesture);
  window.addEventListener('orientationchange',resizeGesture);
  window.screen?.orientation?.addEventListener?.('change',resizeGesture);
  document.addEventListener('visibilitychange',orientation);
  window.addEventListener('blur',()=>{reset();app?.interrupt('blur');orientation();});
  if(window.matchMedia?.('(pointer: coarse)').matches)show();
  let wasLive=false, lastScreen='', lastReady=null, lastLayout=null;
  return {show,bind(value){app=value;orientation();},sync(){
    if(!app)return;
    if(lastScreen!==app.screen){lastScreen=app.screen;orientation();}
    const live=app.screen==='fight'&&!app.paused&&!app.systemPaused;
    if(wasLive&&!live)reset();wasLive=live;
    if(wrap.dataset.live!==String(live))wrap.dataset.live=String(live);
    const layout=app.touchLandscapeLayout;
    document.documentElement.classList.toggle('touch-landscape',!!layout&&app.screen==='fight'&&app.touchUI);
    if(layout!==lastLayout){lastLayout=layout;applyLandscapeTouchLayout(document.documentElement,layout);}
    syncHud(app);
    const fighter=app.st?.f[0];
    const ready=!!fighter&&(fighter.super>=SYS.SUPER.max||fighter.super>=SYS.SUPER.stock&&(!fighter.ch.mech?.canStart||fighter.ch.mech.canStart(app.st,fighter,'SA1')));
    if(ready!==lastReady){lastReady=ready;superButton.classList.toggle('ready',ready);
      superButton.setAttribute('aria-label',ready?'Super disponível':'Super: carregue a barra atacando');}
    document.documentElement.classList.toggle('left-handed',app.preferences.leftHanded);
    document.documentElement.classList.toggle('large-buttons',app.preferences.largeButtons);
    wrap.querySelector('#training-tools').hidden=!(live&&app.mode==='training');
    const question=live&&app.st?.ents.some(e=>e.kind==='cabine');wrap.querySelector('#question').hidden=!question;
    const panel=wrap.querySelector('#lesson-panel'),lesson=app.lesson;panel.hidden=!(live&&app.mode==='tutorial');
    const instruction = lessonPrompt(lesson, TOUCH_LESSON_KEYS);
    const label = panel.querySelector('span');
    if (label.textContent !== instruction) label.textContent = instruction;
    panel.querySelector('button').hidden=!!lesson?.complete;
  },reset};
}

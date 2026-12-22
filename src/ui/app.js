import { drawPaintSpeech } from '../render/paint-speech.js';
import { fightCameraView } from '../render/fight-camera.js';
import { arenaLighting } from '../render/scene-presentation.js';
import { throwPresentation } from '../render/throw-presentation.js';
import { drawStageBackdrop } from '../render/stage-posters.js';
import { stagePosterStatus } from '../render/stage-posters.js';
import { createMatchLoading } from './match-loading.js';
import { encounterStage, STAGES, stageName, canChooseStage } from '../data/stages.js';
import { stageCard, stageConfirm, STAGE_COLUMNS } from './stage-select.js';
import { createStageRoll, advanceStageRoll } from './stage-roulette.js';
import { availableRivals, rivalRoster, isRivalLocked, rivalUnlockChapter } from './rivals.js';
import { drawStageArt, requestStageArt, stageArtStatus } from '../render/stage-packs.js';
import { requestBelemStage, belemStageStatus, drawBelemStage, drawBelemFallback } from '../render/belem-stage.js';
import { createMenuAccess } from './menu-access.js';
import { createPlaytestRecorder } from './playtest-recorder.js';
import { createFrameBudget } from './frame-budget.js';
import { loadPreferences, savePreferences } from './preferences.js';
import { storageStatus } from './storage.js';
import { syncControllerRecovery, controllerRecoveryMessage } from './controller-recovery.js';
import { LESSONS, createLesson, advanceLesson, skipLesson, lessonPrompt, TOUCH_LESSON_KEYS } from './lessons.js';
import { HERO_ENDINGS, CHAPTERS, ENDING_PANELS, bossTactic } from '../data/story.js';
import { SYS } from '../data/system.js';
import { HEROES, BOSSES, ALL } from '../data/characters/index.js';
import { createMatch, step, resetTraining, BAN_LABEL } from '../core/match.js';
import { createBrain, aiInput } from '../core/ai.js';
import { EMPTY_INPUT } from '../core/input.js';
import { drawEffect, prepareSprites, prepareAlternatePreviews, spritePacksFor, hasSprites, spriteSetId, warmSprites, fighterSpriteReadiness } from '../render/sprites.js';
import { laranjaoClone, drawLaranjaoStatus, drawLaranjaoHeadline, drawLaranjaoBanish } from '../render/laranjao-art.js';
import { drawFighter, drawBoxes } from '../render/mannequin.js';
import { drawLivePhone, drawBanStamp, drawAnkleZone, drawFired, drawWings } from '../render/boss-art.js';
import { drawPavanassiStatus } from '../render/pavanassi-art.js';
import { drawFujaoStatus } from '../render/fujao-art.js';
import { drawPaiStatus } from '../render/pai-fujao-art.js';
import { PAI } from '../data/characters/pai-fujao.js';

import { createFx, fxEvents, fxUpdate, fxDrawBack, fxDrawFront, fxDrawScreen, drawEntities } from '../render/fx.js';
import { createHud, drawHud } from '../render/hud.js';
import { text, slab, halftone } from '../render/draw.js';
import { readInput, takePressed, pollPad, clearCombatInput, glyphs, rumble, remapPad, resetPad, PS_NAMES, readInputFrom, takePressedFrom, clearPressed, rumbleOn, padLabel } from './devices.js';
import { COMBOS } from '../data/combos.js';
import { createTracker, trackCombo, createRunner, runnerInput, runnerDone, stepLabel } from '../core/combos.js';
import { audioEvents, audioVolume, adjustAudioVolume, sfx, setMenuAudioActive, setStageAudioActive, selectStageAudio, warmAudio, selectSoundtrack, setSoundtrackActive, unlockAudio } from './audio.js';
import { banterEvents } from './banter.js';
import {drawComicScreen,drawComicPause,FOE_COLS} from './comic-screens.js';
import {comicBackground} from '../render/comic-ui.js';
import { AUDIO_CHANNELS } from './audio-settings.js';
import { titleItem, optionItem, heroCards, moveHero, foeCards, chapterBox } from './retro-screens.js';
import { RETRO as R, ptext, ptextWidth, pwrap, pixelBox, navyBackground, headerBar } from '../render/retro-ui.js';
import { createRun, createRunAt, moveChapter, nextChapter, currentFight, fightLevel, winFight, continueFight, openingPages, closingPages, talkLines, loadProgress, saveCleared, saveCheckpoint, resumeRun, readSeenScenes, saveSeenScene, sceneKey, STORY_SCENE_LABELS, chapterCompletionMessage } from './story.js';

const W = SYS.VIEW_W;
const H = SYS.VIEW_H;
const MENU = [['story', 'MODO HISTÓRIA'], ['versus', 'VS'], ['training', 'TREINO'], ['settings', 'OPÇÕES']];
// Dentro de OPÇÕES: dificuldade, acessibilidade e o que saiu do menu principal.
const OPTIONS = [['diff', 'DIFICULDADE'], ['reducedEffects', 'REDUZIR TREMOR E CLARÕES'], ['leftHanded', 'CONTROLES PARA CANHOTOS'], ['largeButtons', 'BOTÕES MAIORES'], ['controls', 'CONTROLES'], ['audio', 'SOM'], ['gallery', 'FINAIS E CENAS']];
const menuMusicScreens = new Set(['title', 'settings', 'audioSettings', 'controls', 'select', 'select2', 'selectFoe', 'selectStage', 'gallery', 'sceneGallery']);
const audioOptionIndex = OPTIONS.findIndex(([id]) => id === 'audio');
const audioRow = i => ({ x: 360, y: 300 + i * 120, w: 1200, h: 98 });
const comboCard = i => ({ y: 144 + i * 169, h: 157 });
const STORY_SCENES = Object.keys(STORY_SCENE_LABELS);
const DEFAULT_DIFF = 1; // MÉDIO
const loadDiff = () => {
  try {
    const n = +localStorage.getItem('sn-dificuldade');
    const raw = localStorage.getItem('sn-dificuldade');
    return raw !== null && Number.isInteger(n) && n >= 0 && n < SYS.DIFFICULTY.length ? n : DEFAULT_DIFF;
  } catch {
    return DEFAULT_DIFF;
  }
};
const PAUSE = ['CONTINUAR', 'LISTA DE COMBOS', 'LISTA DE GOLPES', 'CONTROLES', 'SOM', 'REINICIAR LUTA', 'SAIR'];
// Na pausa, o item SOM mostra o estado atual (o botão da página some na luta).
const pauseLabels = () => PAUSE.map(item => item === 'SOM' ? (sfx.isMuted() ? 'SOM: DESLIGADO' : 'SOM: LIGADO') : item);
function toggleSound() {
  const muted = sfx.toggleMute();
  const button = typeof document !== 'undefined' && document.getElementById('sound');
  if (button) { button.textContent = muted ? 'SOM: DESLIGADO' : 'SOM: LIGADO'; button.setAttribute('aria-pressed', String(muted)); }
}
const ACTIONS = [['L', 'Leve'], ['M', 'Médio'], ['H', 'Forte'], ['S', 'Especial'], ['G', 'Defesa (Ginga)'], ['T', 'Agarrão'], ['X', 'Super'], ['start', 'Pausa'], ['back', 'Voltar']];
const RESULT = ['REVANCHE', 'TROCAR PERSONAGEM', 'MENU'];
const STORY_LOSE = ['CONTINUAR', 'DESISTIR'];
const DUMMY = ['PARADO', 'DEFENDE TUDO', 'CPU'];
/** Linha i da tela de controles (as 9 ações e, por último, RESTAURAR PADRÃO). */
const controlRow = (i) => ({ x: 160, y: 220 + i * 68, w: 1000, h: 58 });
const KEY_LABEL = { '6H': '→ + Forte', '4H': '← + Forte', '4M': '← + Médio', c1: '→ ← + Leve', c2: '↓ → + Médio', '5S': 'Especial', '6S': '→ + Especial', '2S': '↓ + Especial', '4S': '← + Especial', jS: 'No ar: Especial', SA3: 'Super com 3 barras', SA1: '↓ + Super (1 barra)' };
const ALL_KEY_LABEL = {
  ...KEY_LABEL,
  '5L': 'Leve', '5LL': 'Leve → Leve', '5LLL': 'Leve × 3', '5M': 'Médio', '5H': 'Forte',
  '2L': '↓ + Leve', '2M': '↓ + Médio', '2H': '↓ + Forte', '3H': '↘ + Forte', '6M': '→ + Médio',
  jL: 'No ar: Leve', jM: 'No ar: Médio', jH: 'No ar: Forte',
  throw: 'Agarrão', blindado: 'Ginga + Forte',
  stL: 'Postura: Leve', stM: 'Postura: Médio', stCtr: 'Postura: Contra-ataque',
  stRel0: 'Postura: Corte Rápido', stRel1: 'Postura: Corte Médio', stRel2: 'Postura: Corte Forte', stRel3: 'Postura: Corte Máximo',
};

/** Cria o jogo sobre um canvas. Retorna o objeto do app (útil para testes). */
export function createApp(canvas, devices, opts = {}) {
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  const syncMenu = createMenuAccess(canvas);
  const preferences = loadPreferences();
  const progress = loadProgress(), foes = rivalRoster();
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) preferences.reducedEffects = true;
  const app = {
    preferences, progress, foes, lesson: null, systemPaused: false, screen: 'title', cur: 0, mode: 'story', hero: 0, foe: null, foeCur: foes.length - 1,
    stageId: null, stageCur: 0, stageFrom: 'selectFoe', stageRoll: null,
    st: null, brain: null, fx: createFx(), hud: createHud(),
    cam: (SYS.STAGE_W - W) / 2, frame: 0, paused: false, pcur: 0, sub: null, ccur: 0, kcur: 0, remap: 0, trial: null, demo: null, demoT: 0, inputLog: [], lastIn: null,
    boxes: !!opts.boxes, dummy: 0, level: SYS.DIFFICULTY[loadDiff()].level, diff: loadDiff(), stats: null, overT: 0, vsT: 0,
    autoplay: opts.autoplay || null,
    slots: [null, null], ready: [false, false], hero2: 1, p1src: 'kb',
  };

  app.playtest = createPlaytestRecorder({ getRules: () => ({ system: SYS, characters: [...HEROES, ...BOSSES].map(ch => ({ id: ch.id, hpScale: ch.hpScale, walkF: ch.walkF, walkB: ch.walkB, moves: ch.moves })) }) });

  /** Texto de um item de OPÇÕES, com o valor atual quando é um ajuste. */
  function optionLabel(id, label) {
    if (id === 'diff') return `${label}: ${SYS.DIFFICULTY[app.diff].name}`;
    if (id in preferences) return `${label}: ${preferences[id] ? 'SIM' : 'NÃO'}`;
    return label;
  }

  function refreshRivals() {
    const saved = loadProgress();
    for (const [id, done] of Object.entries(app.progress)) saved[id] = Math.max(saved[id] || 0, done);
    app.progress = saved;
    const id = app.foes[app.foeCur]?.id;
    app.foes = rivalRoster();
    app.foeCur = id ? Math.max(0, app.foes.findIndex(foe => foe?.id === id)) : app.foes.length - 1;
  }

  function enterRivalSelect() {
    refreshRivals();
    app.screen = 'selectFoe';
  }

  function enterStageSelect() {
    app.stageRoll = null;
    app.stageFrom = app.screen;
    app.stageCur = STAGES.findIndex(stage => stage.id === encounterStage(app));
    if (app.stageCur < 0) app.stageCur = 0;
    app.screen = 'selectStage';
  }

  function startFight() {
    app.vsLoading?.cancel();
    clearCombatInput(devices);
    const hero = HEROES[app.hero];
    const D = SYS.DIFFICULTY[app.diff];
    app.level = app.mode === 'story' && app.story ? fightLevel(app.story, D.level) : D.level;
    const fair = ['training', 'tutorial', 'vs2'].includes(app.mode);
    if (app.mode === 'vs2') app.foe = HEROES[app.hero2];
    const matchSeed = (Date.now() & 0xffff) + 1;
    app.st = createMatch({ chars: [hero, app.foe], seed: matchSeed, training: ['training', 'tutorial'].includes(app.mode), dmgMul: fair ? [1, 1] : app.foe?.boss ? D.bossDmg : D.dmg });
    // Luta espelhada: o lado 2 usa a paleta alternativa para dar para distinguir.
    if (app.st.f[0].ch.id === app.st.f[1].ch.id) app.st.f[1].alt = true;
    app.brain = createBrain(app.level);
    app.p1brain = app.autoplay ? createBrain(2) : null;
    app.fx = createFx();
    app.hud = createHud();
    app.stats = { maxCombo: 0, dmg: 0, frames: 0 };
    app.banter = {};
    app.paused = false;
    app.sub = null;
    app.trial = null;
    app.demo = null;
    app.inputLog = [];
    app.overT = 0;
    app.screen = 'fight';
    app.lesson = app.mode === 'tutorial' ? createLesson(app.st.f[0].x) : null;
    if (app.mode === 'story') saveCheckpoint(app.story);
    app.playtest.startMatch(app.st, { partial: false, seed: matchSeed, mode: app.mode, difficulty: app.diff, cpuLevel: app.level, stageId: encounterStage(app), chapter: app.story?.chapter ?? null });
  }

  // Entra na tela de versus e prepara os sprites só dos dois lutadores.
  function enterVs(retry = false) {
    selectSoundtrack({ mode: app.mode, hero: HEROES[app.hero].id, opponent: app.foe?.id }, { reset: !retry && app.mode !== 'story' });
    app.vsLoading?.cancel();
    app.vsT = 0;
    app.vsReady = false;
    app.vsLoad = { phase: 'loading', degraded: false, errors: [] };
    app.screen = 'vs';
    const ids = [HEROES[app.hero], app.foe].flatMap(spritePacksFor);
    const mirrored=HEROES[app.hero]?.id===app.foe?.id;
    let paletteReady=!mirrored;
    const token = app.vsToken = (app.vsToken || 0) + 1;
    // A arena pintada baixa e é pré-montada durante a tela de versus, não no meio da luta.
    setTimeout(warmAudio, 0);
    app.vsPacks = ids;
    app.arenaWarm = false;
    app.arenaUseArt = null;
    const stageId = encounterStage(app), loadingArena = stageId === 'belem' ? requestBelemStage({retry}) : requestStageArt(stageId,{retry:true});
    const effects = () => Promise.all([
      prepareSprites(ids.filter(id => id.startsWith('zanata') && id.endsWith('-fx')), ['fx-estalo','fx-impacto','fx-defesa'], { activate: false, retry }),
      ids.includes('fx-dney') ? prepareSprites(['fx-dney'], ['disparo','recarga','impacto','projetil','laser-carga','laser-feixe','laser-impacto'], { activate: false, retry }) : Promise.resolve(),
    ]);
    app.vsLoading = createMatchLoading({
      graceMs: 5000,
      tasks: [() => loadingArena, () => {
        const bodies=prepareSprites(ids, undefined, { retry });
        const palette=mirrored?prepareAlternatePreviews(fighterSpriteReadiness(app.foe,-1).packs.map(p=>p.id)).then(ready=>{paletteReady=ready;}):Promise.resolve();
        return Promise.all([bodies,palette]).then(effects);
      }],
      canStart() {
        const fighters = opts.requireSprites ? [fighterSpriteReadiness(HEROES[app.hero], 1), fighterSpriteReadiness(app.foe, -1)] : [];
        const stage = stageId === 'belem' ? belemStageStatus() : stageArtStatus(stageId);
        // A 640×360 menu poster would otherwise stay locked for the entire
        // match when the Ver-o-Peso layers take longer than the sprite grace period.
        const painted = stage.ready || !opts.requireStageArt ||
          (stageId !== 'belem' && stagePosterStatus(stageId).ready);
        return { ready: painted && paletteReady && fighters.every(f => f.ready),
          degraded: !stage.ready || fighters.some(f => f.degraded), stage: stageId,
          fighters, missing: fighters.map((f, i) => f.ready ? null : i).filter(i => i !== null) };
      },
      onChange(status) {
        if (app.vsToken !== token || app.screen !== 'vs') return;
        app.vsLoad = status;
        app.vsReady = status.phase === 'ready';
      },
    });
  }

  function pickFoe() {
    if (app.mode === 'story') app.foe = app.story ? ALL[currentFight(app.story).foe] : BOSSES[0];
    else if (['training', 'tutorial'].includes(app.mode)) app.foe = HEROES[1];
    else {
      const pool = availableRivals(app.progress).filter(Boolean);
      app.foe = pool[Math.floor(Math.random() * pool.length)];
    }
  }

  function p2Input() {
    const st = app.st;
    if (app.mode === 'vs2') return readInputFrom(devices, app.slots[1]);
    if (app.mode === 'tutorial') {
      const me = st.f[0], partner = st.f[1];
      if (app.lesson?.index === 1 && Math.abs(me.x - partner.x) > 190) {
        const side = me.x + 180 <= SYS.STAGE_W - SYS.WALL_PAD ? 1 : -1;
        partner.x = me.x + 180 * side;
      }
      return app.lesson?.index === 1 && st.frame % 90 === 0 ? { ...EMPTY_INPUT, L: 1 } : EMPTY_INPUT;
    }
    if (app.mode !== 'training' || app.dummy === 2) return aiInput(st, 1, app.brain);
    if (app.dummy === 1) {
      const a = st.f[0];
      const me = st.f[1];
      const low = a.state === 'attack' && a.move.hits[0]?.guard === 'low';
      const high = a.y > 0 || (a.state === 'attack' && a.move.hits[0]?.guard === 'high');
      return { ...EMPTY_INPUT, x: -(Math.sign(a.x - me.x) || 1), y: low || !high ? (high ? 0 : -1) : 0 };
    }
    return EMPTY_INPUT;
  }

  /** Nome curto de uma fonte de entrada (teclado ou controle). */
  function srcName(src) {
    if (src === 'kb') return 'TECLADO';
    const p = devices.pads[src];
    return p ? `CONTROLE ${src + 1} — ${padLabel(p.id)}` : `CONTROLE ${src + 1}`;
  }

  /** Fontes que podem entrar no versus: o teclado e cada controle conectado. */
  function sources() {
    return ['kb', ...Object.keys(devices.pads).map(Number)];
  }

  /** Fonte (teclado ou controle) que acabou de apertar algo, sem consumir os apertos. */
  function freshSource() {
    return sources().find((src) => Object.keys(src === 'kb' ? devices.kbPressed : devices.pads[src]?.pressed || {}).length);
  }

  /**
   * Seleção do VS: um segundo controle (ou o teclado, se o 1P está no controle)
   * aperta START e a partida vira 2 jogadores, já na escolha simultânea.
   */
  function versusJoinTick() {
    for (const src of sources()) {
      const p = takePressedFrom(devices, src);
      if (src === app.p1src || !p.start) continue;
      app.mode = 'vs2';
      app.slots = [app.p1src, src];
      app.ready = [false, false];
      app.hero2 = (app.hero + 1) % HEROES.length;
      clearPressed(devices);
      sfx.ok();
      rumbleOn(devices, src, 0.4, 0.6, 150);
      app.screen = 'select2';
      return true;
    }
    return false;
  }

  /** Escolha simultânea: cada jogador move o próprio cursor e confirma. */
  function select2Tick() {
    for (let i = 0; i < 2; i++) {
      const src = app.slots[i];
      const p = takePressedFrom(devices, src);
      const key = i === 0 ? 'hero' : 'hero2';
      const okp = p.ok || p.S || p.start || (src === 'kb' && p.L);
      const backp = p.cancel || p.back || (src === 'kb' && p.M);
      if (!app.ready[i]) {
        const next = moveHero(app[key], p);
        if (next !== app[key]) {
          app[key] = next;
          sfx.menu();
        }
        if (okp) {
          app.ready[i] = true;
          sfx.ok();
        } else if (backp) return 'back';
      } else if (backp) app.ready[i] = false;
    }
    return app.ready[0] && app.ready[1] ? 'go' : null;
  }

  /** Começa o desafio de um combo; com demo = true, a CPU mostra como se faz. */
  function startCombo(combo, demo) {
    if (app.systemPaused) return;
    const st = app.st;
    const mid = SYS.STAGE_W / 2;
    st.f[0].x = mid - 90;
    st.f[1].x = mid + 85;
    st.f[0].super = SYS.SUPER.max;
    for (const f of st.f) {
      f.y = 0;
      f.vy = 0;
      f.state = 'idle';
      f.sf = 0;
      f.move = null;
      f.moveKey = null;
      f.comboHits = 0;
    }
    st.ents = [];
    app.trial = createTracker(combo);
    app.demo = demo ? createRunner(combo) : null;
    app.demoT = 0;
    app.dummy = 0;
    app.paused = false;
    app.sub = null;
  }

  /** Guarda as últimas entradas do jogador para o painel do Treino. */
  function logInput(inp) {
    const dirs = { '-1,-1': '↙', '0,-1': '↓', '1,-1': '↘', '-1,0': '←', '1,0': '→', '-1,1': '↖', '0,1': '↑', '1,1': '↗' };
    const face = app.st.f[0].face;
    const d = dirs[`${inp.x * face},${inp.y}`] || '';
    const g = glyphs(devices);
    const keys = ['L', 'M', 'H', 'S', 'G', 'T', 'X'];
    const btns = keys.filter((b) => inp[b] && !(app.lastIn && app.lastIn[b])).map((b) => g[b] || b);
    const sig = `${d}|${keys.filter((b) => inp[b]).join('')}`;
    if (sig !== (app.lastSig || '') && (d || btns.length)) {
      app.inputLog.unshift({ d, b: btns.join(' '), t: app.frame });
      app.inputLog.length = Math.min(app.inputLog.length, 14);
    }
    app.lastSig = sig;
    app.lastIn = inp;
  }

  /** Tela de controles: mostra o controle, testa os botões e troca o mapeamento. Retorna true para sair. */
  function controlsTick(pr, ok, back) {
    const rows = ACTIONS.length + 1;
    if (app.remap) {
      if (app.frame > app.remap && devices.lastRaw != null) {
        remapPad(devices, ACTIONS[app.kcur][0], devices.lastRaw);
        app.remap = 0;
        sfx.ok();
      } else if (pr.back && !devices.padName) app.remap = 0;
      return false;
    }
    if (pr.up) app.kcur = (app.kcur + rows - 1) % rows;
    if (pr.down) app.kcur = (app.kcur + 1) % rows;
    if (back) return true;
    if (ok) {
      if (app.kcur === ACTIONS.length) resetPad(devices);
      else if (devices.padName) {
        devices.lastRaw = null;
        app.remap = app.frame + 8;
      }
    }
    return false;
  }

  function startFundamentals() {
    app.mode = 'tutorial';
    app.hero = 0;
    app.stageId = 'belem';
    pickFoe();
    enterVs();
  }

  const seenScenes = readSeenScenes();
  const seenCurrentScene = () => seenScenes.has(sceneKey(app.story, app.screen));
  function finishStoryScene(next) {
    if (app.storyReplay) {
      app.storyReplay = false;
      app.screen = 'sceneGallery';
      return;
    }
    saveSeenScene(seenScenes, app.story, app.screen);
    app.story.page = 0;
    app.screen = next;
  }

  function replayScene() {
    const id = HEROES[app.hero].id;
    const run = createRunAt(id, app.sceneChapter, app.progress[id]);
    app.story = run;
    app.storyReplay = true;
    app.screen = STORY_SCENES[app.sceneCursor];
    app.storyPages = app.screen === 'storyEnd'
      ? closingPages(run, shortName(HEROES[app.hero]))
      : openingPages(run, shortName(HEROES[app.hero]));
  }

  /** Modo História: começa a turnê com o herói escolhido. */
  function startStory() {
    selectSoundtrack({ mode: 'story', hero: HEROES[app.hero].id }, { reset: true });
    app.storyReplay = false;
    app.story = resumeRun(HEROES[app.hero].id, loadProgress());
    app.storyPages = openingPages(app.story, shortName(HEROES[app.hero]));
    app.screen = 'storyIntro';
  }

  const shortName = (ch) => ch.shortName || ch.name.split(',')[0];

  /** Páginas de HQ (abertura e fechamento): Leve/Enter avança, Médio/Esc volta. */
  function storyPagesTick(ok, back, skip) {
    const run = app.story;
    if (skip && seenCurrentScene() || ok && run.page >= app.storyPages.length - 1 || back && run.page === 0 && app.storyReplay) {
      finishStoryScene('storyMap');
    } else if (ok) run.page++;
    else if (back && run.page > 0) run.page--;
  }

  /** Fim de uma luta da turnê: próxima luta, fechamento do capítulo ou "Continuar?". */
  function storyAfterFight(won) {
    const run = app.story;
    if (!won) {
      app.screen = 'storyLose';
      return;
    }
    if (winFight(run) === 'next') {
      saveCheckpoint(run);
      app.screen = 'storyTalk';
      return;
    }
    const saved = saveCleared(run);
    for (const [id, done] of Object.entries(app.progress)) saved[id] = Math.max(saved[id] || 0, done);
    app.progress = saved;
    refreshRivals();
    app.storyPages = closingPages(run, shortName(HEROES[app.hero]));
    app.screen = 'storyEnd';
  }

  function setDiff(i) {
    app.diff = (i + SYS.DIFFICULTY.length) % SYS.DIFFICULTY.length;
    try {
      localStorage.setItem('sn-dificuldade', String(app.diff));
    } catch { /* sem armazenamento: vale só nesta sessão */ }
  }

  /** Um passo lógico (1/60 s). */
  function tick() {
    syncControllerRecovery(app, devices);
    if (app.screen !== 'fight' || app.paused || app.st?.phase !== 'fight') clearCombatInput(devices);
    if (app.uiBlocked) { takePressed(devices); clearPressed(devices); return; }
    app.frame++;
    app.playtest.transition(app.screen);
    // Quem está mexendo no menu vira o 1P; fora das telas por jogador, os apertos por fonte são descartados.
    const src = freshSource();
    if (src !== undefined && app.screen !== 'select2' && !(app.mode === 'versus' && ['select', 'selectFoe'].includes(app.screen))) app.p1src = src;
    const pr = takePressed(devices);
    if (app.mode === 'versus' && ['select', 'selectFoe'].includes(app.screen)) { if (versusJoinTick()) return; }
    else if (app.screen !== 'select2') clearPressed(devices);
    const horiz = app.screen !== 'title';
    const nav = (n, len) => (app[n] = (app[n] + len + (pr.down || (horiz && pr.right) ? 1 : 0) - (pr.up || (horiz && pr.left) ? 1 : 0)) % len);
    const ok = pr.start || pr.L || pr.S || pr.ok;
    const back = pr.back || pr.M || pr.cancel;
    const skipScene = !app.storyReplay && (pr.T || pr.skipScene);
    // Portrait freezes combat, but the pause menu must still allow controls,
    // move lists and Exit. Hidden tabs remain fully suspended.
    if (app.systemPaused && (document.hidden || app.screen !== 'fight' || !app.paused)) return;
    const menuInput = app.screen !== 'fight' || app.paused;
    if (menuInput && (pr.up || pr.down || pr.left || pr.right)) sfx.menu();
    if (menuInput && ok) sfx.ok();

    if (app.screen === 'title') {
      nav('cur', MENU.length);
      if (ok && MENU[app.cur][0] === 'settings') { app.screen = 'settings'; app.kcur = 0; }
      else if (ok) {
        app.mode = MENU[app.cur][0];
        app.stageId = null;
        app.screen = 'select';
      }
    } else if (app.screen === 'settings') {
      if (pr.up) app.kcur = (app.kcur + OPTIONS.length - 1) % OPTIONS.length;
      if (pr.down) app.kcur = (app.kcur + 1) % OPTIONS.length;
      const id = OPTIONS[app.kcur][0];
      if (back) { app.screen = 'title'; app.cur = MENU.findIndex(([m]) => m === 'settings'); }
      else if (id === 'diff' && (ok || pr.left || pr.right)) setDiff(app.diff + (pr.left ? -1 : 1));
      else if (ok && id === 'controls') { app.screen = 'controls'; app.kcur = 0; app.remap = 0; }
      else if (ok && id === 'audio') { app.screen = 'audioSettings'; app.kcur = 0; }
      else if (ok && id === 'gallery') { app.hero = Math.max(0, HEROES.findIndex(hero => app.progress[hero.id] > 0)); app.screen = 'gallery'; }
      else if (ok) { preferences[id] = !preferences[id]; savePreferences(preferences); }
    } else if (app.screen === 'audioSettings') {
      if (back) { app.screen = 'settings'; app.kcur = audioOptionIndex; }
      else {
        if (pr.up || pr.down) app.kcur = (app.kcur + AUDIO_CHANNELS.length + (pr.down ? 1 : -1)) % AUDIO_CHANNELS.length;
        if (Boolean(pr.left) !== Boolean(pr.right)) {
          adjustAudioVolume(AUDIO_CHANNELS[app.kcur][0], pr.left ? -10 : 10);
        }
      }
    } else if (app.screen === 'gallery') {
      app.hero = (app.hero + HEROES.length + (pr.right ? 1 : 0) - (pr.left ? 1 : 0)) % HEROES.length;
      if ((pr.T || pr.openScenes) && app.progress[HEROES[app.hero].id]) {
        app.sceneChapter = 0;
        app.sceneCursor = 0;
        app.screen = 'sceneGallery';
      } else if (back || ok) { app.screen = 'settings'; app.kcur = OPTIONS.findIndex(([o]) => o === 'gallery'); }
    } else if (app.screen === 'sceneGallery') {
      const count = app.progress[HEROES[app.hero].id];
      if (pr.right || pr.left) app.sceneChapter = (app.sceneChapter + count + (pr.right ? 1 : -1)) % count;
      if (pr.up || pr.down) app.sceneCursor = (app.sceneCursor + 3 + (pr.down ? 1 : -1)) % 3;
      if (back) app.screen = 'gallery';
      else if (ok) replayScene();
    } else if (app.screen === 'select2') {
      const r = select2Tick();
      if (r === 'back') {
        app.slots = [null, null];
        clearPressed(devices);
        app.mode = 'versus';
        app.screen = 'select';
      } else if (r === 'go') {
        app.foe = HEROES[app.hero2];
        enterStageSelect();
      }
    } else if (app.screen === 'controls') {
      if (controlsTick(pr, ok, back)) { app.screen = 'settings'; app.kcur = OPTIONS.findIndex(([o]) => o === 'controls'); }
    } else if (app.screen === 'select') {
      app.hero = moveHero(app.hero, pr);
      if (back) app.screen = 'title';
      else if ((pr.T || pr.fundamentals) && app.mode === 'training') startFundamentals();
      else if (ok && ['versus', 'training'].includes(app.mode)) enterRivalSelect();
      else if (ok && app.mode === 'story') startStory();
      else if (ok) {
        pickFoe();
        enterVs();
      }
    } else if (app.screen === 'storyIntro' || app.screen === 'storyEnd') {
      storyPagesTick(ok, back, skipScene);
    } else if (app.screen === 'storyMap') {
      const run = app.story;
      if (pr.left || pr.right) moveChapter(run, pr.right ? 1 : -1);
      if (back) app.screen = 'title';
      else if (ok && run.cleared && nextChapter(run)) {
        app.story = createRunAt(run.hero, run.chapter + 1, run.done);
        saveCheckpoint(app.story);
        app.storyPages = openingPages(app.story, shortName(HEROES[app.hero]));
        app.screen = 'storyIntro';
      } else if (ok && run.cleared) app.screen = 'title';
      else if (ok && run.intro !== run.chapter) {
        // capítulo trocado no mapa: mostra a abertura dele antes da primeira luta
        run.intro = run.chapter;
        run.page = 0;
        app.storyPages = openingPages(run, shortName(HEROES[app.hero]));
        app.screen = 'storyIntro';
      } else if (ok) {
        run.page = 0;
        app.screen = 'storyTalk';
      }
    } else if (app.screen === 'storyTalk') {
      const n = talkLines(app.story).length;
      if (app.storyReplay && (ok && app.story.page >= n - 1 || back && app.story.page === 0)) finishStoryScene('sceneGallery');
      else if (skipScene && seenCurrentScene() || ok && app.story.page >= n - 1) {
        finishStoryScene('vs');
        pickFoe();
        enterVs();
      } else if (ok) app.story.page++;
      else if (back && app.story.page > 0) app.story.page--;
    } else if (app.screen === 'storyLose') {
      nav('cur', STORY_LOSE.length);
      if (ok && app.cur === 0) {
        continueFight(app.story);
        saveCheckpoint(app.story);
        startFight();
      } else if (ok) app.screen = 'title';
    } else if (app.screen === 'selectFoe') {
      const n = app.foes.length;
      app.foeCur = (app.foeCur + n + (pr.right ? 1 : 0) - (pr.left ? 1 : 0) + (pr.down ? FOE_COLS : 0) - (pr.up ? FOE_COLS : 0)) % n;
      if (back) app.screen = 'select';
      else if (ok && !isRivalLocked(app.foes[app.foeCur], app.progress)) {
        const pool = availableRivals(app.progress).filter(Boolean);
        app.foe = app.foes[app.foeCur] || pool[Math.floor(Math.random() * pool.length)];
        enterStageSelect();
      }
    } else if (app.screen === 'selectStage') {
      if (app.stageRoll) {
        if (back) { app.stageRoll = null; app.stageCur = STAGES.length; }
        else {
          const previous = app.stageRoll.index;
          const done = advanceStageRoll(app.stageRoll);
          app.stageCur = app.stageRoll.index;
          if (previous !== app.stageCur && !preferences.reducedEffects) sfx.menu();
          if (done) {
            app.stageId = STAGES[app.stageRoll.target].id;
            app.stageRoll = null;
            enterVs();
          }
        }
      } else {
        const n = STAGES.length + 1;
        const move = (pr.right ? 1 : 0) - (pr.left ? 1 : 0) + (pr.down ? STAGE_COLUMNS : 0) - (pr.up ? STAGE_COLUMNS : 0);
        app.stageCur = (app.stageCur + n + move) % n;
        if (back) {
          app.screen = app.stageFrom;
          if (app.screen === 'select2') app.ready = [false, false];
        } else if (ok) {
          if (STAGES[app.stageCur]) {
            app.stageId = STAGES[app.stageCur].id;
            enterVs();
          } else if (preferences.reducedEffects) {
            app.stageId = STAGES[createStageRoll(STAGES.length).target].id;
            enterVs();
          } else {
            app.stageRoll = createStageRoll(STAGES.length);
            app.stageCur = app.stageRoll.index;
          }
        }
      }
    } else if (app.screen === 'vs') {
      app.vsT++;
      if (back) {
        app.vsLoading?.cancel();
        app.vsToken++;
        if (app.mode === 'tutorial') { app.mode = 'training'; app.screen = 'select'; }
        else if (canChooseStage(app.mode)) app.screen = 'selectStage';
        else app.screen = app.mode === 'story' ? 'storyMap' : 'select';
      }
      else if (app.vsLoad?.phase === 'failed' && ok) enterVs(true);
      else if (app.vsReady && app.arenaWarm && ((ok && app.vsT > 20) || app.vsT > 240)) startFight();
    } else if (app.screen === 'fight') {
      const st = app.st;
      if (app.mode === 'training') {
        if (pr.boxes) app.boxes = !app.boxes;
        if (pr.dummy) { app.dummy = (app.dummy + 1) % DUMMY.length; app.playtest.note(st, { t: 'dummyChanged', mode: DUMMY[app.dummy] }); }
        if (pr.level) {
          app.level = (app.level + 1) % 3;
          app.brain.level = app.level;
          app.playtest.note(st, { t: 'cpuLevelChanged', level: app.level });
        }
      }
      if (app.paused) {
        // START nas telas internas da pausa volta direto para a luta; na lista da pausa ele
        // confirma a opção marcada (como em todos os menus), e a pausa abre em CONTINUAR.
        const canResume = !app.systemPaused && !app.missingControllers?.length;
        if (pr.start && app.sub) { if (canResume) app.paused = false; app.sub = null; return; }
        if (app.sub === 'moves') {
          if (ok || back) app.sub = null;
        } else if (app.sub === 'controls') {
          if (controlsTick(pr, ok, back)) app.sub = null;
        } else if (app.sub === 'combos') {
          const list = COMBOS[st.f[0].ch.id] || [];
          nav('ccur', Math.max(1, list.length));
          const combo = list[app.ccur];
          if (back) app.sub = null;
          else if (combo && app.mode === 'training' && (pr.L || pr.T)) startCombo(combo, true);
          else if (combo && app.mode === 'training' && ok) startCombo(combo, false);
          else if (ok) app.sub = null;
        } else {
          nav('pcur', PAUSE.length);
          if (back) app.paused = !canResume;
          else if (ok) {
            const item = PAUSE[app.pcur];
            if (item === 'CONTINUAR') { if (canResume) app.paused = false; }
            else if (item === 'LISTA DE COMBOS') {
              app.sub = 'combos';
              app.ccur = 0;
            } else if (item === 'LISTA DE GOLPES') app.sub = 'moves';
            else if (item === 'CONTROLES') {
              app.sub = 'controls';
              app.kcur = 0;
              app.remap = 0;
            } else if (item === 'SOM') toggleSound();
            else if (item === 'REINICIAR LUTA') { if (canResume) startFight(); }
            else { app.screen = 'title'; app.paused = false; app.sub = null; }
          }
        }
        return;
      }
      if ((pr.start || pr.back) && st.phase === 'fight') {
        app.paused = true;
        app.pcur = 0;
        return;
      }
      if (app.mode === 'tutorial' && (pr.skip || pr.level)) skipLesson(app.lesson);
      if (pr.reset && st.training) { resetTraining(st); audioEvents(st, app.mode); app.playtest.note(st, { t: 'trainingReset', source: 'manual' }); app.demo = null; app.trial = null; app.brain = createBrain(app.level); }
      // câmera lenta no nocaute
      if (st.phase === 'ko' && st.pf < 60 && app.frame % 2) return;
      let in0 = app.p1brain ? aiInput(st, 0, app.p1brain) : app.mode === 'vs2' ? readInputFrom(devices, app.slots[0]) : readInput(devices);
      if (app.demo) {
        in0 = runnerInput(app.demo, st);
        if (runnerDone(app.demo).finished || ++app.demoT > 360) app.demo = null;
      }
      logInput(in0);
      const in1 = p2Input();
      app.playtest.beforeStep(st);
      step(st, in0, in1);
      app.playtest.recordStep(st, in0, in1);
      advanceLesson(app.lesson, st);
      st.events.push(...banterEvents(st, app.banter));
      trackCombo(app.trial, st);
      for (const e of st.events) {
        if (app.mode === 'vs2') {
          // cada controle vibra pelo seu lutador: forte quando apanha, leve quando acerta
          if (e.t === 'hit') {
            rumbleOn(devices, app.slots[e.side], 0.25, 0.35, 70);
            rumbleOn(devices, app.slots[1 - e.side], 0.7, 0.5, e.super ? 160 : 90);
          } else if (e.t === 'ko') for (const s of app.slots) rumbleOn(devices, s, 1, 1, 450);
          else if (e.t === 'super') rumbleOn(devices, app.slots[e.side], 0.5, 0.8, 220);
        } else if (e.t === 'hit') rumble(devices, e.side === 0 ? 0.25 : 0.7, e.side === 0 ? 0.35 : 0.5, e.super ? 160 : 70);
        else if (e.t === 'ko') rumble(devices, 1, 1, 450);
        else if (e.t === 'super' && e.side === 0) rumble(devices, 0.5, 0.8, 220);
      }
      fxEvents(app.fx, st);
      audioEvents(st, app.mode);
      fxUpdate(app.fx);
      for (const e of st.events) {
        if (e.t === 'hit' && e.side === 0) {
          app.stats.maxCombo = Math.max(app.stats.maxCombo, e.combo);
          app.stats.dmg += e.dmg;
        }
      }
      if (st.phase === 'fight') app.stats.frames++;
      if (st.phase === 'over' && ++app.overT > 100) {
        app.cur = 0;
        if (app.mode === 'story' && app.story) storyAfterFight(st.winner === 0);
        else app.screen = 'result';
      }
    } else if (app.screen === 'result') {
      nav('cur', RESULT.length);
      if (ok) {
        if (app.cur === 0) startFight();
        else if (app.cur === 1) {
          app.ready = [false, false];
          clearPressed(devices);
          app.screen = app.mode === 'vs2' ? 'select2' : 'select';
        }
        else app.screen = 'title';
        app.cur = 0;
      }
    }
  }

  function backdrop() {
    comicBackground(c,app.frame,true);
  }

  // Use current arena art; the embedded current poster covers loading failures.
  function drawArena(stage, frame, warm = false, viewport, cameraX = app.cam) {
    // A late arena must not upload its full textures in the middle of a fight.
    // Belém requires the full set of layers in VS. Never lock its menu thumbnail.
    const useArt=stage==='belem'||app.screen!=='fight'||app.arenaUseArt!==false;
    const ready = useArt && (stage === 'belem' ? drawBelemStage(c, cameraX, frame, warm, { viewport })
      : drawStageArt(c, stage, cameraX, frame, { reducedEffects: preferences.reducedEffects, warm, viewport }));
    if (!ready && stage === 'belem' && drawBelemFallback(c, viewport)) return false;
    if (!ready) drawStageBackdrop(c, stage, 0, viewport?.top || 0, viewport?.width || W, (viewport?.bottom || H) - (viewport?.top || 0));
    return ready;
  }

  // Primeiro desenho de cada imagem sobe a textura para a GPU (60-250 ms). Faz isso
  // na tela de versus, por baixo dela, para o primeiro quadro da luta sair liso.
  function warmArena() {
    if (app.arenaWarm || !app.vsReady) return;
    c.save();
    try {
      const stage = encounterStage(app);
      app.arenaUseArt=drawArena(stage, 0, true);
      if (stage === 'belem' && opts.requireStageArt && !app.arenaUseArt) {
        throw Error('Ver-o-Peso ainda não está pronto');
      }
      warmSprites(c, app.vsPacks || []);
      app.arenaWarm = true;
    } catch (error) {
      app.vsLoading?.cancel();
      app.vsReady = false;
      app.vsLoad = { phase: 'failed', degraded: false, errors: [{ task: 'warm', message: String(error?.message || error) }] };
    } finally { c.restore(); }
  }

  function drawFight() {
    const viewportWidth = app.fightViewportWidth || W;
    // Opaque base prevents a fractional camera/alpha edge from retaining pixels
    // from the previous frame, even while scenery assets are loading.
    c.save(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.filter = 'none'; c.fillStyle = '#14101e'; c.fillRect(0, 0, viewportWidth, H); c.restore();
    const st = app.st;
    const [a, b] = st.f;
    if (app.cameraMatch !== st) { app.camera = null; app.cameraMatch = st; }
    const poses = throwPresentation(st);
    const cameraFighters = st.f.map(f => { const p=poses.get(f); return p ? {...f,x:p.x,y:p.y} : f; });
    const camera = app.camera = fightCameraView(cameraFighters, app.camera, app.presentationDeltaMs,
      { compactHud: app.touchUI && !app.mobilePortrait, portrait: app.mobilePortrait,
        viewportWidth, externalHud: app.touchLandscape });
    app.cam = camera.x;
    const lighting = arenaLighting(encounterStage(app), preferences.reducedEffects);
    const fx = app.fx;
    if (preferences.reducedEffects) { fx.shake = 0; fx.flash = 0; }
    const sx = fx.shake ? (Math.random() - 0.5) * fx.shake * 2 : 0;
    const sy = fx.shake ? (Math.random() - 0.5) * fx.shake * 2 : 0;
    // Arena and actors share the exact same camera shake and zoom; HUD stays still.
    c.save(); c.translate(sx, sy + camera.offsetY); c.scale(camera.zoom, camera.zoom);
    // A wider scenery window supplies fresh pixels on every edge during shake.
    // The floor projection uses that wider centre, then shifts back by padding.
    const padding = 128;
    c.translate(-padding, 0);
    drawArena(encounterStage(app), st.frame, false,
      { ...camera, width: camera.width + padding * 2, top: camera.top - padding, bottom: camera.bottom + padding },
      app.cam - padding); c.restore();
    fxDrawScreen(c, fx, 'under', { width: viewportWidth });
    c.save(); c.translate(sx, sy + camera.offsetY); c.scale(camera.zoom, camera.zoom);
    c.translate(-app.cam, 0);
    fxDrawBack(c, fx);
    for (const f of st.f) if (f.ch.id === 'pai-fujao') drawAnkleZone(c, f, PAI.zoneX, PAI.zoneR, app.frame);
    const order = b.state === 'attack' || a.state === 'hitstun' || a.state === 'thrown' ? [a, b] : [b, a];
    // cópias falsas do Laranjão: o mesmo boneco, sem sombra, com outra manchete
    for (const e of st.ents) {
      if (e.kind !== 'clone') continue;
      const owner = st.f[e.owner];
      if (e.dead || owner.status.banished > 0) continue;
      const clone = laranjaoClone(owner, e, app.frame);
      drawLaranjaoStatus(c, clone.fighter, app.frame, 'back');
      drawFighter(c, clone.fighter, clone.frame, { lighting });
      drawLaranjaoStatus(c, clone.fighter, app.frame, 'front');
      drawLaranjaoHeadline(c, clone.fighter, e.headline, app.frame);
    }
    for (const fighter of order) {
      const presentation = poses.get(fighter);
      const f = presentation ? { ...fighter, x: presentation.x, y: presentation.y, spriteSource: fighter } : fighter;
      if (f.status.banished > 0) {
        if (!st.f.some(o => o.ch.id === 'laranjao') || !drawLaranjaoBanish(c, f)) drawFired(c, f, app.frame);
        continue;
      }
      drawLaranjaoStatus(c, f, app.frame, 'back');
      if (f.ch.id === 'djabo' && f.ch.form === 2 && !hasSprites(spriteSetId(f))) drawWings(c, f, app.frame);
      const absorb = fx.parts.find(p => p.k === 'absorb' && p.side === f.side);
      c.save();
      if (absorb) {
        const t = absorb.t / absorb.dur;
        const scale = Math.max(.08, 1 - t * .92);
        c.translate(absorb.x + (absorb.target - absorb.x) * t, absorb.y - 220 * t);
        c.scale(scale, Math.max(.06, 1 - t));
        c.translate(-f.x, -(SYS.GROUND_Y - f.y));
        c.globalAlpha = Math.max(.1, 1 - t);
      }
      drawPaiStatus(c, f, app.frame, 'back');
      drawFighter(c, f, app.frame + f.side * 17, { lighting, presentation });
      if (f.ch.id === 'chupetinha') drawLivePhone(c, f, app.frame);
      drawBanStamp(c, f, BAN_LABEL);
      drawPavanassiStatus(c, f, app.frame);
      drawFujaoStatus(c, f, app.frame);
      drawPaiStatus(c, f, app.frame, 'front');
      drawLaranjaoStatus(c, f, app.frame, 'front');
      if (f.ch.id === 'laranjao' && f.res.headline && st.ents.some((e) => e.kind === 'clone' && e.owner === f.side)) drawLaranjaoHeadline(c, f, f.res.headline, app.frame);
      if (absorb && absorb.t / absorb.dur > .35) {
        c.translate(f.x, SYS.GROUND_Y - f.y);
        c.scale(absorb.face,1);
        drawEffect(c,'franco','adversario-sugado',absorb.t/absorb.dur,-220,-480,440,480);
      }
      c.restore();
    }
    drawEntities(c, st);
    fxDrawFront(c, fx, st);
    if (app.boxes) for (const f of st.f) drawBoxes(c, f);
    c.restore();
    if (!app.mobilePortrait && !app.touchLandscape) drawHud(c, st, app.hud, app.touchUI);
    if (app.mode === 'vs2') {
      text(c, '1P', 90, 168, 34, '#ffcf2a');
      text(c, '2P', viewportWidth - 90, 168, 34, '#35d6c0');
    }
    fxDrawScreen(c, fx, 'over', { width: viewportWidth });
    if (!fx.banner && !fx.big) for (const f of st.f) drawPaintSpeech(c, f, camera);
    if (app.mode === 'tutorial' && !document.documentElement.classList.contains('touch')) {
      const lesson = LESSONS[app.lesson.index];
      const keys = glyphs(devices);
      slab(c, 350, 160, 1220, 130, '#17131b', 10);
      text(c, lesson?.title || 'PRÁTICA CONCLUÍDA', W / 2, 190, 32, '#ffcf2a');
      text(c, lessonPrompt(app.lesson, keys), W / 2, 240, 25, '#fff');
    }
    if (app.mode === 'training') {
      drawTrial();
      drawInputLog();
      drawTrainingReadout(a.move);
    }
    if (app.paused) drawPause();
  }

  function drawPause() {
    c.fillStyle = 'rgba(23,19,27,.9)';
    c.fillRect(0,0,W,H);
    if (app.sub === 'moves') return drawMoveList();
    if (app.sub === 'combos') return drawComboList();
    if (app.sub === 'controls') return drawControls();
    drawComicPause(c, app, pauseLabels(), bossHint());
  }

  /** Lista de golpes: especiais e supers à esquerda, comandos básicos à direita. */
  function drawMoveList() {
    const ch = app.st.f[0].ch;
    navyBackground(c);
    headerBar(c, 'LISTA DE GOLPES', ch.name);
    pixelBox(c, 60, 160, 880, 540, '#000428', '#5878ff', 6);
    ptext(c, 'ESPECIAIS E SUPERS', 90, 200, 4, 'yellow', 'left');
    let y = 252;
    let turbo = false;
    for (const [key, label] of Object.entries(KEY_LABEL)) {
      const m = ch.moves[key];
      if (!m) continue;
      turbo ||= !!m.turbo;
      ptext(c, label, 90, y, 3, 'cyan', 'left', 330);
      ptext(c, m.name + (m.turbo ? ' *' : ''), 440, y, 3, 'creamOut', 'left', 480);
      y += 46;
    }
    if (turbo) ptext(c, '* GINGA + ESPECIAL = TURBINADO', 90, 672, 3, 'dim', 'left');
    pixelBox(c, 60, 720, 880, 270, '#000', R.yellow, 6);
    ptext(c, `MECÂNICA: ${ch.mechName}`, 90, 762, 4, 'gold', 'left', 820);
    pwrap(ch.mechDesc, 820, 3).slice(0, 6).forEach((l, i) => ptext(c, l, 90, 812 + i * 32, 3, 'cream', 'left'));
    pixelBox(c, 980, 160, 880, 830, '#000428', '#5878ff', 6);
    ptext(c, 'COMANDOS BÁSICOS', 1010, 200, 4, 'yellow', 'left');
    [['LEVE → MÉDIO → FORTE', 'Combo básico; termine com Especial e Super'],
      ['↓ + FORTE / ↘ + FORTE', 'Gancho antiaéreo / Rasteira'],
      ['→ + MÉDIO', 'Golpe de cima (acerta quem defende agachado)'],
      ['LEVE + MÉDIO (OU O)', 'Agarrão: aperte de novo para escapar'],
      ['GINGA (SEGURAR)', 'Defesa em pé, agachado e no ar; no tempo exato, Defesa Perfeita'],
      ['→ + GINGA NUM GOLPE QUE ACERTOU', 'Arrancada: corre e continua o combo'],
      ['GINGA + FORTE', 'Golpe Blindado: aguenta 2 golpes e derruba'],
      ['LEVE + MÉDIO DEFENDENDO', 'Empurrão: afasta o atacante (1 gomo de Ginga)'],
      ['GANCHO ACERTOU + SEGURAR ↑', 'Pulo alto: emende golpes no ar'],
      ['BOTÃO DE GOLPE AO CAIR', 'Rolamento: levanta rolando (← ou → escolhe o lado)'],
      ['→→ / ←←', 'Correr / Recuo rápido']].forEach(([cmd, what], i) => {
      const yy = 252 + i * 68;
      ptext(c, cmd, 1010, yy, 3, 'cyan', 'left', 820);
      ptext(c, what, 1010, yy + 28, 3, 'cream', 'left', 820);
    });
    const gg = glyphs(devices);
    ptext(c, `${devices.kind === 'controle' ? '○' : 'ESC'} VOLTAR   •   LEVE ${gg.L} • MÉDIO ${gg.M} • FORTE ${gg.H} • ESPECIAL ${gg.S} • DEFESA ${gg.G} • AGARRÃO ${gg.T} • SUPER ${gg.X}`, W / 2, 1040, 3, 'silver', 'center', 1840);
  }

  /** Lista de combos do lutador; no Treino, cada um pode ser praticado ou demonstrado. */
  function drawComboList() {
    const ch = app.st.f[0].ch;
    const list = COMBOS[ch.id] || [];
    const g = glyphs(devices);
    navyBackground(c);
    headerBar(c, 'LISTA DE COMBOS', ch.name);
    if (!list.length) ptext(c, 'ESTE PERSONAGEM AINDA NÃO TEM COMBOS NA LISTA.', W / 2, 500, 5, 'cream');
    list.forEach((cb, i) => {
      const { y, h } = comboCard(i);
      const sel = i === app.ccur;
      pixelBox(c, 100, y, 1720, h, sel ? '#14082c' : '#000428', sel ? R.yellow : '#5878ff', 6);
      if (sel && app.frame % 30 < 20) ptext(c, '▶', 70, y + 33, 5, 'gold');
      ptext(c, `${i + 1}. ${cb.name}`, 140, y + 33, 5, sel ? 'gold' : 'creamOut', 'left', 1300);
      const t = app.trial && app.trial.combo === cb ? app.trial : null;
      if (t && t.done) ptext(c, '✓ COMPLETO', 1490, y + 33, 4, 'green', 'right');
      if (app.st.training) {
        pixelBox(c, 1520, y + 54, 270, 44, '#25184e', '#5878ff', 3);
        ptext(c, 'DEMONSTRAR', 1655, y + 76, 3, 'cream');
      }
      let x = 140;
      cb.steps.forEach((st, k) => {
        const lab = stepLabel(st, g).toUpperCase();
        const w = ptextWidth(lab, 4) + 36;
        pixelBox(c, x, y + 66, w, 42, '#000', sel ? R.cream : '#8088b0', 4);
        ptext(c, lab, x + w / 2, y + 87, 4, 'creamOut');
        x += w + 14;
        if (k < cb.steps.length - 1) { ptext(c, '→', x + 14, y + 87, 3, 'yellow'); x += 42; }
      });
      ptext(c, cb.tip, 140, y + 130, 3, 'dim', 'left', 1640);
    });
    const back = devices.kind === 'controle' ? '○' : 'ESC';
    const hint = app.mode === 'training'
      ? `${g.S} TREINAR ESTE COMBO   •   ${g.L} VER DEMONSTRAÇÃO   •   ${back} VOLTAR`
      : `NO TREINO DÁ PARA TREINAR CADA COMBO E VER A DEMONSTRAÇÃO   •   ${back} VOLTAR`;
    ptext(c, hint, W / 2, 1040, 4, 'blue', 'center', 1840);
  }

  function drawAudioSettings() {
    navyBackground(c);
    headerBar(c, 'SOM', 'OPÇÕES');
    AUDIO_CHANNELS.forEach(([id, label], i) => {
      const r = audioRow(i), selected = app.kcur === i;
      pixelBox(c, r.x, r.y, r.w, r.h, selected ? '#14082c' : '#000428', selected ? R.yellow : '#5878ff', 4);
      ptext(c, label, r.x + 45, r.y + r.h / 2, 5, selected ? 'gold' : 'creamOut', 'left');
      ptext(c, `${audioVolume(id)}%`, r.x + 970, r.y + r.h / 2, 6, 'cyan', 'center');
      ptext(c, '-', r.x + 835, r.y + r.h / 2, 5, 'creamOut', 'center');
      ptext(c, '+', r.x + 1103, r.y + r.h / 2, 5, 'creamOut', 'center');
    });
    ptext(c, '← →  AJUSTAR VOLUME    •    VOLTAR', W / 2, 1040, 4, 'blue', 'center', 1840);
  }

  /** Controles: mapeamento do controle à esquerda, teste de botões à direita. */
  function drawControls() {
    const g = devices.padName;
    navyBackground(c);
    headerBar(c, 'CONTROLES', g ? 'CONTROLE CONECTADO' : 'TECLADO');
    ptext(c, g ? `CONECTADO: ${g.slice(0, 70)}` : 'NENHUM CONTROLE: CONECTE (USB OU BLUETOOTH) E APERTE QUALQUER BOTÃO NELE.', 160, 172, 3, g ? 'green' : 'yellow', 'left', 1700);
    const held = { ...(devices.pad || {}) };
    for (const [k, v] of Object.entries(devices.held || {})) if (v) held[k] = true;
    const row = (i, label, value, waiting) => {
      const r = controlRow(i), sel = i === app.kcur;
      pixelBox(c, r.x, r.y, r.w, r.h, sel ? '#14082c' : '#000428', sel ? R.yellow : '#5878ff', 4);
      ptext(c, label, r.x + 30, r.y + r.h / 2, 4, sel ? 'gold' : 'creamOut', value == null ? 'left' : 'left', 520);
      if (value != null) ptext(c, value, r.x + r.w - 30, r.y + r.h / 2, 4, waiting ? 'gold' : 'cyan', 'right', 420);
    };
    ACTIONS.forEach(([a, label], i) => {
      const btn = Object.entries(devices.padMap).filter(([, v]) => v === a).map(([b]) => PS_NAMES[b] || `B${b}`).join(' / ') || '—';
      const waiting = i === app.kcur && app.remap;
      row(i, label.toUpperCase(), waiting ? 'APERTE O BOTÃO NOVO…' : btn.toUpperCase(), waiting);
    });
    row(ACTIONS.length, 'RESTAURAR PADRÃO', null, false);
    // teste de botões: tudo que está apertado acende
    pixelBox(c, 1220, 220, 600, 660, '#000', R.yellow, 6);
    ptext(c, 'TESTE DE BOTÕES', 1520, 270, 5, 'gold');
    for (const [k, sym, x, yy] of [['up', '↑', 1520, 390], ['down', '↓', 1520, 530], ['left', '←', 1440, 460], ['right', '→', 1600, 460]]) {
      pixelBox(c, x - 40, yy - 34, 80, 68, held[k] ? '#7dff8a' : '#1c1c66', held[k] ? '#ffffff' : '#5878ff', 4);
      ptext(c, sym, x, yy, 5, held[k] ? 'ink' : 'creamOut');
    }
    ACTIONS.slice(0, 7).forEach(([a, label], i) => {
      const x = 1270 + (i % 4) * 128;
      const yy = 680 + Math.floor(i / 4) * 92;
      pixelBox(c, x, yy - 34, 114, 68, held[a] ? '#7dff8a' : '#1c1c66', held[a] ? '#ffffff' : '#5878ff', 4);
      ptext(c, label.split(' ')[0].toUpperCase(), x + 57, yy, 3, held[a] ? 'ink' : 'creamOut', 'center', 100);
    });
    ptext(c, g ? '✕ TROCA O BOTÃO DA AÇÃO ESCOLHIDA   •   ○ VOLTAR' : 'TECLADO: J K L I GOLPES • U DEFESA • O AGARRÃO • P SUPER • ENTER PAUSA • ESC VOLTAR', W / 2, 1040, 4, 'blue', 'center', 1840);
  }

  /** Painel do desafio de combo (Treino). */
  function drawTrial() {
    const t = app.trial;
    if (!t) return;
    const g = glyphs(devices);
    const top = 340;
    slab(c, 30, top, 640, 80 + t.combo.steps.length * 52, 'rgba(18,8,12,.82)', 16);
    text(c, `${app.demo ? 'DEMONSTRAÇÃO' : 'DESAFIO'}: ${t.combo.name}`, 60, top + 32, 32, '#ffcf2a', 'left');
    t.combo.steps.forEach((s, i) => {
      const y = top + 82 + i * 52;
      const done = t.done || i < t.idx;
      const cur = !t.done && i === t.idx;
      text(c, `${done ? '✔' : cur ? '▶' : '·'} ${stepLabel(s, g)}`, 70, y, 34, done ? '#7dff8a' : cur ? '#fff' : '#8a7a84', 'left', '#12080c', 5);
    });
    if (t.fails && !t.done && t.idx === 0) text(c, 'Caiu: recomece do início', 60, top + 82 + t.combo.steps.length * 52, 24, '#ff8a7a', 'left', '#12080c', 4);
  }

  /** Leitura de treino abaixo da linha do chão. */
  function drawTrainingReadout(move) {
    if (app.touchUI && !app.boxes) return;
    const center = (app.fightViewportWidth || W) / 2;
    slab(c, center - 190, 963, 380, 84, 'rgba(18,8,12,.86)', 9);
    if (!app.touchUI) {
      text(c, `F1 caixas ${app.boxes ? 'SIM' : 'NÃO'} · F2 ${DUMMY[app.dummy]} · F3 CPU ${app.level + 1}`, center, 982, 18, '#fff');
    }
    if (move) {
      text(c, move.name, center, 1008, 22, '#ffe14a');
      text(c, `Preparo ${move.startup} · Ativo ${move.active} · Recup. ${move.recovery}`, center, 1032, 18, '#fff');
    }
  }

  /** Últimas entradas do jogador (Treino). */
  function drawInputLog() {
    app.inputLog.forEach((e, i) => {
      c.globalAlpha = Math.max(0.25, 1 - i * 0.06);
      text(c, `${e.d} ${e.b}`.trim(), (app.fightViewportWidth || W) - 120, 250 + i * 44, 32, '#fff', 'right', '#12080c', 5);
    });
    c.globalAlpha = 1;
  }

  function drawNotice() {
    const warning = !storageStatus().persistent && app.screen !== 'fight';
    const n = devices.notice?.t > 0 ? devices.notice : warning ? {text:'PROGRESSO SÓ NESTA ABA · SALVAMENTO INDISPONÍVEL',t:60} : null;
    if (!n || n.t <= 0) return;
    n.t--;
    c.globalAlpha = Math.min(1, n.t / 30);
    slab(c, W / 2 - 440, 940, 880, 60, '#12080c', 16, '#7dff8a');
    text(c, n.text, W / 2, 970, 30, '#7dff8a', 'center', null);
    c.globalAlpha = 1;
  }

  const bossHint = () => controllerRecoveryMessage(app) || bossTactic(app.foe?.id, glyphs(devices), document.documentElement.classList.contains('touch'));

  function syncAccessibleMenus() {
    const items = [], add = (id, label, x, y, w, h, activate, selected = false, focus) => items.push({ id, label, x, y, w, h, activate, selected, focus });
    const press = k => { devices.pressed[k] = true; };
    const choose = (field, i) => { app[field] = i; press('ok'); };
    let title = 'Salvadores Nacionais', description = '';
    if (app.screen === 'title') MENU.forEach(([id, label], i) => { const r = titleItem(i); add(id, label, r.x, r.y, r.w, r.h, () => choose('cur', i), app.cur === i, () => { app.cur = i; }); });
    else if (app.screen === 'select' || app.screen === 'selectFoe') {
      const rival = app.screen === 'selectFoe', list = rival ? app.foes : HEROES, field = rival ? 'foeCur' : 'hero';
      title = rival ? 'Escolha o rival' : 'Escolha seu Salvador';
      const ch = list[app[field]], locked = rival && isRivalLocked(ch, app.progress);
      description = locked ? `Chefe bloqueado. Conclua o capítulo ${rivalUnlockChapter(ch)} da História com qualquer Salvador para liberar.` : ch ? `${ch.name} · ${ch.style}. ${ch.mechDesc}` : 'Surpresa: um rival liberado será sorteado.';

      const boxes = rival ? foeCards(list.length) : heroCards(app.mode === 'story');
      list.forEach((ch, i) => {
        const r = boxes[i], blocked = rival && isRivalLocked(ch, app.progress), chapter = blocked ? rivalUnlockChapter(ch) : 0;
        add(`pick-${i}`, blocked ? `Bloqueado · Cap. ${chapter}` : ch?.name || 'Aleatório', r.x, r.y, r.w, r.h, () => { app[field] = i; }, app[field] === i, () => { app[field] = i; });
        const item = items.at(-1); item.locked = blocked; item.chapter = chapter;
        if (!blocked) item.icon = globalThis.__COMIC_UI?.assets['icon-' + ch?.id]?.url;
      });
      if (!rival && app.mode === 'training') add('fundamentals', 'Fundamentos com Franco', 640, 911, 640, 62, () => press('fundamentals'));
      add('confirm-selection', locked ? 'Chefe bloqueado' : 'Confirmar escolha', 660, 985, 600, 50, () => press('ok'));
      items.at(-1).disabled = locked;
    } else if (app.screen === 'selectStage') {
      title = 'Escolha o mapa';
      description = app.stageRoll ? 'Sorteando mapa…' : `${app.mode === 'training' ? 'Treino' : app.mode === 'vs2' ? 'Versus · 2 jogadores' : 'Versus CPU'} · ${stageName(STAGES[app.stageCur]?.id)}`;
      [...STAGES, { id: 'random', name: 'ALEATÓRIO' }].forEach((stage, i) => {
        const r = stageCard(i);
        add(`stage-${stage.id}`, stage.name, r.x, r.y, r.w, r.h, () => { if (!app.stageRoll) app.stageCur = i; }, app.stageCur === i, () => { if (!app.stageRoll) app.stageCur = i; });
        items.at(-1).disabled = !!app.stageRoll;
      });
      const r = stageConfirm;
      add('confirm-stage', app.stageRoll ? 'Sorteando mapa…' : 'Confirmar mapa', r.x, r.y, r.w, r.h, () => press('ok'));
      items.at(-1).disabled = !!app.stageRoll; items.at(-1).busy = !!app.stageRoll;
    } else if (['storyIntro', 'storyEnd', 'storyTalk', 'storyMap', 'storyLose'].includes(app.screen)) {
      const run = app.story; title = `Capítulo ${run.chapter + 1} · ${CHAPTERS[run.chapter].place}`;
      if (app.screen === 'storyIntro' || app.screen === 'storyEnd') description = app.storyPages[run.page] || '';
      if (app.screen === 'storyTalk') { const line = talkLines(run, glyphs(devices), document.documentElement.classList.contains('touch'))[run.page]; description = `${line?.who ? ALL[line.who].name + ': ' : ''}${line?.say || ''}`; }
      if (app.screen === 'storyLose') { title = 'A turnê não pode parar'; ['Continuar', 'Desistir'].forEach((label, i) => add(`continue-${i}`, label, 880, 620 + i * 91, 850, 64, () => choose('cur', i))); }
      else {
        if (app.screen === 'storyMap') {
          description = run.cleared ? chapterCompletionMessage(run) : `Próximo confronto: ${CHAPTERS[run.chapter].bossName}.`;
          if (!run.cleared && run.idx === 0) CHAPTERS.forEach((ch, i) => { const r = chapterBox(i); if (i <= run.done) add(`chapter-${i}`, `${ch.n} · ${ch.bossName}`, r.x, r.y, r.w, r.h, () => { Object.assign(run, createRunAt(run.hero, i, run.done), { intro: -1 }); saveCheckpoint(run); }); });
        }
        if (app.screen !== 'storyMap' && !app.storyReplay && seenCurrentScene()) add('skip-scene', 'Pular trecho já visto', 690, 1018, 555, 62, () => press('skipScene'));
        add('next', app.screen === 'storyMap' ? (run.cleared && !nextChapter(run) ? 'Voltar ao menu' : 'Seguir para o confronto') : 'Continuar', 1400, 1018, 480, 62, () => press('ok'));
        add('previous', app.screen === 'storyMap' ? 'Menu' : app.storyReplay && run.page === 0 ? 'Voltar às cenas' : 'Página anterior', 30, 1018, 650, 62, () => press('back'));
      }
    } else if (app.screen === 'vs') {
      title = `${HEROES[app.hero].name} × ${app.foe.name}`; description = `Mapa: ${stageName(encounterStage(app))}. ${app.mode === 'story' ? 'Os Salvadores lutam juntos contra os chefes da turnê.' : app.foe.mechDesc}`;
      const ready = app.vsReady && app.arenaWarm;
      if (app.vsLoad?.phase === 'failed') {
        description = 'Não foi possível preparar esta luta. Tente novamente ou volte para escolher.';
        add('retry-loading', 'Tentar novamente', 650, 800, 620, 200, () => enterVs(true));
      } else {
        add('fight', ready ? 'Começar luta' : 'Carregando lutadores…', 650, 800, 620, 200, () => press('ok'));
        items.at(-1).disabled = !ready; items.at(-1).busy = !ready;
      }
      add('back', 'Voltar', 40, 1005, 380, 60, () => press('back'));
    } else if (app.screen === 'result') {
      title = app.st.winner === null ? 'Empate' : app.mode === 'vs2' ? `${app.st.winner + 1}P VENCE!` : app.st.winner === 0 ? 'Vitória!' : 'Derrota';
      RESULT.forEach((label, i) => add(`result-${i}`, label, 880, 681 + i * 91, 850, 64, () => choose('cur', i), app.cur === i));
    } else if (app.screen === 'settings') {
      title = 'Opções';
      OPTIONS.forEach(([id, label], i) => { const r = optionItem(i); add(id, optionLabel(id, label), r.x, r.y, r.w, r.h, () => choose('kcur', i), app.kcur === i, () => { app.kcur = i; }); });
    } else if (app.screen === 'audioSettings') {
      title = 'Som';
      AUDIO_CHANNELS.forEach(([id, label], i) => {
        const r = audioRow(i), volume = audioVolume(id);
        const select = () => { app.kcur = i; };
        const adjust = delta => { select(); adjustAudioVolume(id, delta); sfx.menu(); };
        add(`volume-${id}-down`, `Diminuir ${label.toLowerCase()} · ${volume}%`, r.x + 760, r.y, 150, r.h, () => adjust(-10), false, select);
        add(`volume-${id}-up`, `Aumentar ${label.toLowerCase()} · ${volume}%`, r.x + 1028, r.y, 150, r.h, () => adjust(10), false, select);
        items.at(-2).disabled = volume === 0;
        items.at(-1).disabled = volume === 100;
      });
    } else if (app.screen === 'gallery') {
      title = `Finais · ${HEROES[app.hero].name}`; description = (app.progress[HEROES[app.hero].id] || 0) >= CHAPTERS.length ? `${HERO_ENDINGS[HEROES[app.hero].id]} ${ENDING_PANELS[HEROES[app.hero].id].detail}` : 'Complete a História com este Salvador para liberar seu final.';
      if (app.progress[HEROES[app.hero].id]) add('open-scenes', 'Rever cenas', 1050, 865, 480, 80, () => press('openScenes'));
      add('hero-previous', 'Salvador anterior', 730, 755, 485, 105, () => press('left')); add('hero-next', 'Próximo Salvador', 1355, 755, 485, 105, () => press('right'));
    } else if (app.screen === 'sceneGallery') {
      const chapter = CHAPTERS[app.sceneChapter];
      title = 'Cenas da turnê';
      description = `${HEROES[app.hero].name} · Capítulo ${chapter.n} · ${chapter.place}`;
      add('chapter-previous', 'Capítulo anterior', 100, 280, 440, 67, () => press('left'));
      add('chapter-next', 'Próximo capítulo', 1380, 280, 440, 67, () => press('right'));
      STORY_SCENES.forEach((scene, i) => add(`scene-${i}`, STORY_SCENE_LABELS[scene], 550, 365 + i * 150, 820, 105, () => choose('sceneCursor', i), i === app.sceneCursor));
    } else if (app.screen === 'controls' || (app.screen === 'fight' && app.paused && app.sub === 'controls')) {
      title = 'Controles'; description = 'Toque: direcional e botões na luta. Teclado: WASD/setas, J/K/L, I especial, U defesa, O agarrão, P super. Conecte um controle para remapear.';
      ACTIONS.forEach(([key, label], i) => { const r = controlRow(i); add(`control-${key}`, label, r.x, r.y, r.w, r.h, () => choose('kcur', i), app.kcur === i); });
      { const r = controlRow(ACTIONS.length); add('control-reset', 'Restaurar padrão', r.x, r.y, r.w, r.h, () => choose('kcur', ACTIONS.length)); }
    } else if (app.screen === 'fight' && app.paused) {
      title = 'Pausado'; description = bossHint();
      if (app.sub === 'moves') { title = 'Lista de golpes'; description = Object.entries(app.st.f[0].ch.moves).filter(([key]) => key !== 'click').map(([key, m]) => `${ALL_KEY_LABEL[key] || key}: ${m.name}`).join(' · '); }
      else if (app.sub === 'combos') {
        title = 'Lista de combos'; description = 'Escolha um combo para praticar ou peça uma demonstração.';
        const keys = document.documentElement.classList.contains('touch') ? TOUCH_LESSON_KEYS : glyphs(devices);
        (COMBOS[app.st.f[0].ch.id] || []).forEach((combo, i) => {
          const { y, h } = comboCard(i);
          add(`combo-${i}`, `${combo.name}: ${combo.steps.map(step => stepLabel(step, keys)).join(' → ')}`, 100, y, app.st.training ? 1400 : 1720, h, () => { app.ccur = i; if (app.st.training) startCombo(combo, false); }, i === app.ccur, () => { app.ccur = i; });
          if (app.st.training) add(`demo-${i}`, `Demonstrar ${combo.name}`, 1520, y + 50, 270, 52, () => startCombo(combo, true));
        });
      } else pauseLabels().forEach((label, i) => add(`pause-${i}`, label, 750, 355 + i * 76, 650, 64, () => choose('pcur', i), app.pcur === i));
    } else if (app.screen === 'select2') {
      title = 'Versus 2 jogadores'; description = 'Cada jogador entra e escolhe com seu próprio controle. O teclado pode ser um dos jogadores.';
    }
    const movesPage = app.screen === 'fight' && app.paused && app.sub === 'moves';
    if (app.screen !== 'title' && (items.length || movesPage) && !['storyIntro', 'storyEnd', 'storyTalk', 'storyMap'].includes(app.screen)) add('back', 'Voltar', 20, 1018, 500, 62, () => press('back'));
    // A connected gamepad remains responsible for its own player slot; no synthetic joins.
    if (!items.length && app.screen === 'select2') add('back', 'Voltar', 20, 1018, 500, 62, () => press('back'));
    const endingPanel = app.screen === 'gallery' && (app.progress[HEROES[app.hero].id] || 0) >= CHAPTERS.length
      || app.screen === 'storyEnd' && app.story.chapter === CHAPTERS.length - 1 && app.story.page === 4;
    const selecting = app.screen === 'select' || app.screen === 'selectFoe';
    const preview = app.screen === 'selectFoe' && isRivalLocked(app.foes[app.foeCur], app.progress) ? null : app.screen === 'result' ? app.st.f[app.st.winner ?? 0].ch : selecting ? (app.screen === 'selectFoe' ? app.foes[app.foeCur] : HEROES[app.hero]) :
      ['vs', 'select2', 'gallery', 'storyIntro', 'storyEnd', 'storyTalk', 'storyMap', 'storyLose'].includes(app.screen) ? HEROES[app.hero] : null;
    const details = [];
    if (app.screen === 'result') details.push(
      { label: 'TEMPO DE LUTA', value: `${Math.round(app.stats.frames / 60)} s` },
      { label: 'COMBO MÁXIMO', value: `${app.stats.maxCombo} ${app.stats.maxCombo === 1 ? 'ACERTO' : 'ACERTOS'}` },
      { label: 'DANO CAUSADO', value: String(app.stats.dmg) },
      { label: 'ROUNDS', value: `${app.st.f[0].rounds} × ${app.st.f[1].rounds}` });
    if (app.screen === 'select2') {
      [app.hero, app.hero2].forEach((hero, i) => details.push({ label: `JOGADOR ${i + 1}`, value: `${HEROES[hero].name} · ${app.slots[i] == null ? 'Aguardando controle' : srcName(app.slots[i])} · ${app.ready[i] ? 'PRONTO' : 'Escolhendo'}` }));
    }
    if (app.screen === 'fight' && app.paused && app.sub === 'moves') {
      const hero = app.st.f[0].ch;
      description = `${hero.mechName}: ${hero.mechDesc}`;
      for (const [key, m] of Object.entries(app.st.f[0].ch.moves)) if (key !== 'click') details.push({ label: ALL_KEY_LABEL[key] || key, value: m.name });
    }
    if (app.screen === 'controls' || app.screen === 'fight' && app.sub === 'controls') {
      const g = glyphs(devices);
      for (const item of items) if (item.id.startsWith('control-') && item.id !== 'control-reset') {
        const key = item.id.slice(8), i = ACTIONS.findIndex(([action]) => action === key);
        const pad = Object.entries(devices.padMap).filter(([, action]) => action === key).map(([b]) => PS_NAMES[b] || `B${b}`).join(' / ');
        item.label += ` · ${app.remap && app.kcur === i ? 'Aperte o botão novo…' : devices.padName ? pad || '—' : g[key] || key}`;
      }
    }
    if (!storageStatus().persistent) description += ' Progresso somente nesta aba: não foi possível salvar no navegador.';
    if ((app.systemPaused || app.missingControllers?.length) && app.screen === 'fight') for (const item of items) {
      if (['pause-0', 'pause-5'].includes(item.id) || item.id.startsWith('combo-') || item.id.startsWith('demo-')) item.disabled = true;
    }
    return syncMenu(title, description, items, { endingPanel, screen: app.screen, sub: app.sub, selectionTheme: app.mode !== 'story' && ['select', 'selectFoe'].includes(app.screen) ? 'retro' : '', preview, opponent: app.screen === 'vs' ? app.foe : app.screen === 'select2' ? HEROES[app.hero2] : null, chapter: app.story?.chapter, details,
      lockedChapter: app.screen === 'selectFoe' && isRivalLocked(app.foes[app.foeCur], app.progress) ? rivalUnlockChapter(app.foes[app.foeCur]) : 0,
      stagePreview: app.screen === 'selectStage' ? STAGES[app.stageCur]?.id || 'random' : null });
  }

  let lastPresentationTime = null;
  function render(now) {
    app.presentationDeltaMs = Number.isFinite(now) && lastPresentationTime !== null ? Math.max(0, now - lastPresentationTime) : 1000 / 60;
    if (Number.isFinite(now)) lastPresentationTime = now;
    if(document.body.dataset.screen!==app.screen)document.body.dataset.screen=app.screen;
    if (app.screen !== 'selectStage') selectStageAudio(encounterStage(app));
    const storyMusic = app.mode === 'story' && !app.storyReplay && ['storyIntro', 'storyMap', 'storyTalk', 'storyEnd', 'storyLose'].includes(app.screen);
    setSoundtrackActive((storyMusic || ['vs', 'fight', 'result'].includes(app.screen)) && !app.paused && !document.hidden);
    setStageAudioActive(app.screen === 'fight' && !app.paused && !document.hidden);
    setMenuAudioActive(menuMusicScreens.has(app.screen));
    app.onRender?.();
    c.setTransform(app.touchLandscape ? canvas.height / H : canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    if (app.screen === 'vs') warmArena();
    const touchMenu = syncAccessibleMenus();
    document.body.dataset.paused = String(app.paused || app.systemPaused);
    // The responsive native menu fully covers the canvas; avoid rendering the
    // same PC menu underneath it on every frame.
    if (touchMenu) return;
    app.lessonKey = glyphs(devices).T || 'L1';
    app.canSkipScene = !app.storyReplay && ['storyIntro', 'storyTalk', 'storyEnd'].includes(app.screen) && seenCurrentScene();
    if(drawComicScreen(c,app,{menu:MENU,options:OPTIONS.map(([id,label])=>[id,optionLabel(id,label)]),srcName,keys:{pad:devices.kind==='controle', glyphs:glyphs(devices)}})){drawNotice();return;}
    if (app.screen === 'fight') drawFight();
    else if (app.screen === 'controls') drawControls();
    else if (app.screen === 'audioSettings') drawAudioSettings();
    else backdrop();
    drawNotice();
  }

  let last = 0;
  let acc = 0;
  const frameBudget = createFrameBudget();
  app.renderScale = 1;
  function loop(now) {
    pollPad(devices);
    if (Object.values(devices.pressed).some(Boolean)) unlockAudio();
    app.renderScale = frameBudget.observe(now - last, app.touchUI && app.screen === 'fight' && !app.paused);
    app.renderBudget = frameBudget.status();
    acc += Math.min(100, now - last);
    last = now;
    let n = 0;
    while (acc >= 1000 / 60 && n++ < 5) {
      tick();
      acc -= 1000 / 60;
    }
    render(now);
    app.raf = requestAnimationFrame(loop);
  }

  app.interrupt = reason => {
    clearPressed(devices); devices.held = {}; devices.touch = {}; clearCombatInput(devices);
    if (app.screen === 'fight') { app.paused = true; app.sub = null; app.pcur = 0; }
    app.systemPaused = reason === 'hidden';
  };
  app.releaseInterruption = () => { app.systemPaused = false; };
  app.tick = tick;
  app.render = render;
  app.startFight = startFight;
  app.enterVs = enterVs; // testes automáticos de desempenho
  app.pickFoe = pickFoe;
  app.startStory = startStory;
  app.run = () => {
    last = performance.now();
    app.raf = requestAnimationFrame(loop);
  };
  return app;
}

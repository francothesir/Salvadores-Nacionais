import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step } from '../../src/core/match.js';
import { EMPTY_INPUT } from '../../src/core/input.js';
import { applyHit } from '../../src/core/combat.js';
import { ALL, HEROES, BOSSES } from '../../src/data/characters/index.js';
import { CHAPTERS, heroReply, bossTactic } from '../../src/data/story.js';
import { SYS } from '../../src/data/system.js';
import { fightCameraView } from '../../src/render/fight-camera.js';
import { animFor } from '../../src/render/anim.js';
import { spriteProgress } from '../../src/render/sprite-timing.js';
import { ALTERNATE_PALETTES } from '../../src/data/alternate-palettes.js';

const inp = (o = {}) => ({ ...EMPTY_INPUT, ...o });

test('câmera não encolhe Pai do Fujão, Laranjão nem Chupetinha bruscamente ao pular ou tomar anti-aéreo', () => {
  for (const bossId of ['pai-fujao', 'laranjao', 'chupetinha']) {
    for (const heroId of ['franco', 'cica', 'ryuchi']) {
      const st = createMatch({ chars: [ALL[heroId], ALL[bossId]], seed: 7 });
      st.phase = 'fight';
      let cam = fightCameraView(st.f, null, 1000 / 60);
      const base = cam.zoom;
      let minZoom = base;
      for (let i = 0; i < 55; i++) {
        const i0 = i < 5 ? inp({ x: 1, y: 1 }) : i === 18 ? inp({ H: 1 }) : inp();
        const i1 = i === 10 ? inp({ x: 1, S: 1 }) : inp();
        step(st, i0, i1);
        cam = fightCameraView(st.f, cam, 1000 / 60);
        minZoom = Math.min(minZoom, cam.zoom);
      }
      const dropPct = (1 - minZoom / base) * 100;
      assert.ok(dropPct < 5, `${heroId} vs ${bossId} caiu ${dropPct.toFixed(1)}%`);
    }
  }
});

test('empurrão na defesa (pushblock) exige saldo de 1000 de Ginga e não sai de graça', () => {
  const st = createMatch({ chars: [ALL.franco, ALL.ryuchi], training: true, seed: 3 });
  st.phase = 'fight';
  const [a, b] = st.f;
  a.x = 1200; b.x = 1360;
  a.state = 'blockstun'; a.stun = 15; a.ginga = 500; a.gingaPause = 30; a.burnout = false;
  step(st, inp({ T: 1 }), inp());
  assert.equal(a.pushblocked, false);
  assert.equal(a.ginga, 500);
  assert.ok(!st.events.some(e => e.t === 'pushblock'));

  a.ginga = SYS.PUSHBLOCK.cost;
  step(st, inp({ T: 1 }), inp());
  assert.equal(a.pushblocked, true);
  assert.ok(st.events.some(e => e.t === 'pushblock'));
});

test('transformação do Djabo Fase 1 não tem stun sobrescrito por Frost/Trap', () => {
  const st = createMatch({ chars: [ALL.majis, ALL.djabo], seed: 5 });
  st.phase = 'fight';
  const [hero, boss] = st.f;
  boss.hp = 10;
  boss.status.frost = 2;
  const hit = { ...hero.ch.moves['5S'].hits[0], dmg: 9999, effects: [{ t: 'frost', n: 1 }] };
  applyHit(st, hero, boss, hit, { type: 'move', m: hero.ch.moves['5S'] });
  assert.equal(boss.ch.form, 2);
  assert.equal(boss.stun, boss.status.invuln);
});

test('Ciça derruba alvo no chão com 2S e c2, usa os 6 quadros em 6S/SA1 e tem paleta alternativa e falas', () => {
  for (const key of ['2S', 'c2']) {
    const st = createMatch({ chars: [ALL.cica, ALL.belga], training: true, seed: 9 });
    st.phase = 'fight';
    st.f[0].x = 1200; st.f[1].x = 1360;
    const hit = ALL.cica.moves[key].hits[0];
    applyHit(st, st.f[0], st.f[1], hit, { type: 'move', m: ALL.cica.moves[key] });
    assert.equal(st.f[1].state, 'air_hit', key + ' deve derrubar');
    assert.ok(st.f[1].kd, key + ' deve definir kd');
  }
  for (const key of ['6S', 'SA1']) {
    const move = ALL.cica.moves[key];
    const frames = new Set();
    for (let sf = 0; sf < move.total; sf++) {
      const f = { ch: ALL.cica, state: 'attack', moveKey: key, move, sf };
      frames.add(Math.floor(spriteProgress(f, animFor(f, sf)) * 6));
    }
    assert.ok(frames.has(3), `${key} deve percorrer o quadro 3`);
  }
  assert.ok(ALTERNATE_PALETTES.cica);
  assert.ok(heroReply('cica', 'zanata'));
  assert.ok(heroReply('cica', 'djabo'));
});

test('retorno de banimento não mata lutador com 1 HP sem KO', () => {
  const st = createMatch({ chars: [ALL.franco, ALL.laranjao], seed: 4 });
  st.phase = 'fight';
  st.f[0].hp = 1;
  st.f[0].status.banished = 1;
  st.f[0].status.banishDmg = 1200;
  step(st, inp(), inp());
  assert.equal(st.f[0].hp, 1);
});

test('nomes atualizados (OBELGA, CAPETA ZANETA, FRANCO THE SIR!, Giro do Gueto) e HUDs limpos', () => {
  assert.equal(ALL.belga.name, 'OBELGA');
  assert.equal(ALL.zanata.name, 'CAPETA ZANETA');
  assert.equal(CHAPTERS[0].bossName, 'CAPETA ZANETA');
  assert.equal(ALL.franco.name, 'FRANCO THE SIR!');
  assert.equal(ALL.franco.shortName, 'FRANCO');
  assert.equal(ALL.franco.moves['6S'].name, 'Giro do Gueto');
  assert.match(bossTactic('pai-fujao'), /tornozeleira para dar choque/);

  const chupHud = ALL.chupetinha.mech.hud({ res: { live: true, signal: 3, offT: 0 } });
  assert.notEqual(chupHud.label, chupHud.readyText);

  const larArmored = ALL.laranjao.mech.hud({ res: { armor: 2 } });
  assert.equal(larArmored.text, '');
  const larEmpty = ALL.laranjao.mech.hud({ res: { armor: 0 } });
  assert.equal(larEmpty.text, 'SEM TARIFA');

  const paiReady = ALL['pai-fujao'].mech.hud({ res: { foro: 6, foroT: 0, fury: false, callT: 0 } });
  assert.equal(paiReady.text, '');
  const fujaoReady = ALL.fujao.mech.hud({ res: { board: 0, cornered: false, escapeCD: 0 } });
  assert.equal(fujaoReady.text, '');
});
